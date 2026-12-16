import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CustomersService } from './customers.service';
import { ListAdminCustomersQueryDto } from './dto/list-admin-customers-query.dto';
import { UpdateCustomerBlockDto } from './dto/update-customer-block.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  findAll(@Query() query: ListAdminCustomersQueryDto) {
    return this.customersService.findAllAdmin(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.customersService.findOneAdmin(id);
  }

  @Patch(':id/block')
  updateBlock(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerBlockDto,
  ) {
    return this.customersService.setBlocked(id, dto.isBlocked);
  }
}
