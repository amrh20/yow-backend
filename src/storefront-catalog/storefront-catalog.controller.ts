import { Controller, Get, Param, Query } from '@nestjs/common';
import { StorefrontProductsQueryDto } from './dto/storefront-products-query.dto';
import { StorefrontCatalogService } from './storefront-catalog.service';

@Controller('store')
export class StorefrontCatalogController {
  constructor(private readonly storefrontCatalogService: StorefrontCatalogService) {}

  @Get('categories')
  listCategories() {
    return this.storefrontCatalogService.listCategories();
  }

  @Get('products')
  listProducts(@Query() query: StorefrontProductsQueryDto) {
    return this.storefrontCatalogService.listProducts(query);
  }

  @Get('products/:id')
  getProduct(@Param('id') id: string) {
    return this.storefrontCatalogService.getProduct(id);
  }
}