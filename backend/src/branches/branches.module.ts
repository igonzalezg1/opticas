import { Module } from '@nestjs/common';
import { BranchesController, CatalogsController } from './branches.controller';

@Module({
  controllers: [BranchesController, CatalogsController],
})
export class BranchesModule {}
