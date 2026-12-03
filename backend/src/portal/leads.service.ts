import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { branchFilter } from '../common/branch-scope';
import { localDate } from '../common/dates';
import { normalizePhone } from '../common/mexico';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { ProspectsService } from '../crm/prospects.service';
import { InboxService, preview } from '../inbox/inbox.service';
import { Product } from '../inventory/product.entity';
import { StockService } from '../inventory/stock.service';
import { Optica } from '../opticas/optica.entity';
import { RealtimeService } from '../realtime/realtime.service';
import { UserRole } from '../users/user.entity';
import { CreateLeadDto } from './dto/public.dto';
import { LeadListQueryDto, UpdateLeadDto } from './dto/staff.dto';
import { Lead, LeadStatus } from './lead.entity';
import { PublicCatalogService } from './public-catalog.service';

export interface LeadView {
  id: number;
  status: LeadStatus;
  name: string;
  phone: string;
  email: string | null;
  message: string | null;
  patientId: number | null;
  branch: { id: number; name: string } | null;
  product: { id: number; name: string } | null;
  createdAt: Date;
}

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead) private readonly leads: Repository<Lead>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly catalog: PublicCatalogService,
    private readonly prospects: ProspectsService,
    private readonly stock: StockService,
    private readonly realtime: RealtimeService,
    private readonly inbox: InboxService,
  ) {}

  async create(dto: CreateLeadDto): Promise<{ received: true }> {
    const phone = normalizePhone(dto.phone);
    if (!phone) {
      throw new BadRequestException('El teléfono debe tener 10 dígitos');
    }
    const optica: Optica = await this.catalog.findVisibleOptica(dto.opticaSlug);
    const branch = dto.branchId
      ? await this.branches.findOneBy({
          id: dto.branchId,
          opticaId: optica.id,
          active: true,
        })
      : await this.branches.findOne({
          where: { opticaId: optica.id, active: true },
          order: { id: 'ASC' },
        });
    if (!branch) throw new NotFoundException('Sucursal no encontrada');
    if (dto.productId) {
      const product = await this.products.findOneBy({
        id: dto.productId,
        opticaId: optica.id,
        active: true,
        published: true,
      });
      if (!product) throw new NotFoundException('Producto no encontrado');
    }
    await this.stock.transaction(async (manager) => {
      const now = new Date();
      const lead = await manager.save(
        manager.create(Lead, {
          opticaId: optica.id,
          branchId: branch.id,
          productId: dto.productId ?? null,
          name: dto.name.trim(),
          phone,
          email: dto.email?.trim().toLowerCase() || null,
          message: dto.message?.trim() || null,
          privacyAcceptedAt: now,
        }),
      );
      const patient = await this.prospects.upsertByPhone(manager, {
        opticaId: optica.id,
        branchId: branch.id,
        name: lead.name,
        phone,
        email: lead.email,
        source: 'portal',
        privacyAcceptedAt: now,
      });
      lead.patientId = patient.id;
      await manager.save(lead);
      await this.prospects.scheduleFollowUp(manager, {
        opticaId: optica.id,
        branchId: branch.id,
        patientId: patient.id,
        type: 'portal_lead',
        dueOn: localDate(now, branch.timezone),
        note: lead.message ?? 'Dejó sus datos en el portal',
        refType: 'lead',
        refId: lead.id,
      });
      this.realtime.publish(
        {
          type: 'lead.created',
          data: { leadId: lead.id, branchId: lead.branchId },
          audience: {
            kind: 'optica',
            opticaId: optica.id,
            branchId: lead.branchId,
          },
        },
        manager,
      );
      await this.inbox.notifyStaff(
        manager,
        {
          opticaId: optica.id,
          branchId: lead.branchId,
          roles: [UserRole.Owner, UserRole.Seller],
        },
        {
          type: 'lead.new',
          mail: true,
          title: 'Contacto nuevo del portal',
          body: `${lead.name} dejó sus datos${lead.message ? `: ${preview(lead.message)}` : ' para que lo contacten'}.`,
          refType: 'lead',
          refId: lead.id,
          data: { branchId: lead.branchId },
        },
      );
    });
    return { received: true };
  }

  private async views(rows: Lead[]): Promise<LeadView[]> {
    const branchIds = rows.flatMap((row) => row.branchId ?? []);
    const productIds = rows.flatMap((row) => row.productId ?? []);
    const [branches, products] = await Promise.all([
      branchIds.length
        ? this.branches.findBy({ id: In(branchIds) })
        : Promise.resolve([]),
      productIds.length
        ? this.products.findBy({ id: In(productIds) })
        : Promise.resolve([]),
    ]);
    return rows.map((row) => {
      const branch = branches.find((item) => item.id === row.branchId);
      const product = products.find((item) => item.id === row.productId);
      return {
        id: row.id,
        status: row.status,
        name: row.name,
        phone: row.phone,
        email: row.email,
        message: row.message,
        patientId: row.patientId,
        branch: branch ? { id: branch.id, name: branch.name } : null,
        product: product ? { id: product.id, name: product.name } : null,
        createdAt: row.createdAt,
      };
    });
  }

  async list(user: AuthUser, query: LeadListQueryDto): Promise<Page<LeadView>> {
    const { limit, skip } = pageOf(query);
    const [rows, total] = await this.leads.findAndCount({
      where: {
        opticaId: opticaOf(user),
        ...branchFilter(user),
        ...(query.status ? { status: query.status } : {}),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take: limit,
    });
    return toPage(await this.views(rows), total, query);
  }

  async update(
    user: AuthUser,
    id: number,
    dto: UpdateLeadDto,
  ): Promise<LeadView> {
    const lead = await this.leads.findOneBy({
      id,
      opticaId: opticaOf(user),
      ...branchFilter(user),
    });
    if (!lead) throw new NotFoundException('Contacto no encontrado');
    lead.status = dto.status;
    await this.leads.save(lead);
    return (await this.views([lead]))[0];
  }
}
