import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  controllers: [ProductsController, InventoryController],
  providers: [ProductsService, InventoryService],
  exports: [ProductsService],
})
export class InventoryModule {}
