import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { parseObjectId } from '../common/utils/object-id';
import { CustomersService } from '../customers/customers.service';
import {
  Customer,
  CustomerDocument,
} from '../customers/schemas/customer.schema';
import {
  Product,
  ProductDocument,
} from '../products/schemas/product.schema';
import { StorefrontCatalogService } from '../storefront-catalog/storefront-catalog.service';

@Injectable()
export class StorefrontWishlistService {
  constructor(
    @InjectModel(Customer.name)
    private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    private readonly customersService: CustomersService,
    private readonly catalogService: StorefrontCatalogService,
  ) {}

  async getWishlist(customerId: string) {
    const customer = await this.customersService.findById(customerId);
    const productIds = wishlistIds(customer);

    if (productIds.length === 0) {
      return { items: [], productIds };
    }

    const products = await this.productModel
      .find({
        _id: { $in: customer.wishlist ?? [] },
        isAvailable: true,
      })
      .populate('categoryId', 'name')
      .exec();

    const byId = new Map(products.map((product) => [product.id, product]));
    const items = productIds.flatMap((id) => {
      const product = byId.get(id);
      return product ? [this.catalogService.toListItem(product)] : [];
    });

    return { items, productIds };
  }

  async toggle(customerId: string, productId: string) {
    const objectId = parseObjectId(productId, 'productId');
    await this.assertProductExists(objectId);

    const customer = await this.customersService.findById(customerId);
    const alreadyFavorite = (customer.wishlist ?? []).some(
      (id) => String(id) === productId,
    );

    const updated = alreadyFavorite
      ? await this.customerModel
          .findByIdAndUpdate(
            customer._id,
            { $pull: { wishlist: objectId } },
            { new: true },
          )
          .exec()
      : await this.customerModel
          .findByIdAndUpdate(
            customer._id,
            { $addToSet: { wishlist: objectId } },
            { new: true },
          )
          .exec();

    if (!updated) {
      throw new NotFoundException('Customer not found');
    }

    const ids = wishlistIds(updated);
    return {
      isFavorite: !alreadyFavorite,
      wishlistIds: ids,
      count: ids.length,
    };
  }

  async remove(customerId: string, productId: string) {
    const objectId = parseObjectId(productId, 'productId');
    const customer = await this.customersService.findById(customerId);

    const updated = await this.customerModel
      .findByIdAndUpdate(
        customer._id,
        { $pull: { wishlist: objectId } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException('Customer not found');
    }

    const ids = wishlistIds(updated);
    return {
      wishlistIds: ids,
      count: ids.length,
    };
  }

  private async assertProductExists(productId: Types.ObjectId) {
    const exists = await this.productModel.exists({ _id: productId });
    if (!exists) {
      throw new NotFoundException('Product not found');
    }
  }
}

function wishlistIds(customer: CustomerDocument): string[] {
  return (customer.wishlist ?? []).map((id) => String(id));
}
