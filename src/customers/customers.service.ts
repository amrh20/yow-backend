import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model, QueryFilter, Types } from 'mongoose';
import { resolvePagination } from '../common/dto/pagination-query.dto';
import { isDuplicateKeyError } from '../common/utils/mongo';
import { parseObjectId } from '../common/utils/object-id';
import { ListAdminCustomersQueryDto } from './dto/list-admin-customers-query.dto';
import {
  Customer,
  CustomerAddress,
  CustomerDocument,
} from './schemas/customer.schema';

export interface PublicCustomer {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  mobileNumber: string;
  phoneNumber: string;
  addresses: Array<{
    id: string;
    phoneNumber: string;
    city: string;
    area: string;
    district: string;
    mainAddress: string;
    additionalDetails: string;
    buildingNumber: string;
    floor: string;
    apartment: string;
    postalCode: string;
    latitude: number | null;
    longitude: number | null;
    isDefault: boolean;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminCustomer {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  mobileNumber: string;
  isBlocked: boolean;
  addressesCount: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name)
    private readonly customerModel: Model<CustomerDocument>,
  ) {}

  async register(
    fullName: string,
    mobileNumber: string,
    password: string,
  ): Promise<CustomerDocument> {
    const normalizedMobile = mobileNumber.trim();
    try {
      return await this.customerModel.create({
        fullName: fullName.trim(),
        mobileNumber: normalizedMobile,
        passwordHash: await bcrypt.hash(password, 10),
        addresses: [],
        cart: [],
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('Mobile number is already registered');
      }
      throw error;
    }
  }

  async findByMobileWithPassword(
    mobileNumber: string,
  ): Promise<CustomerDocument | null> {
    return this.customerModel
      .findOne({ mobileNumber: mobileNumber.trim() })
      .select('+passwordHash')
      .exec();
  }

  async validatePassword(
    customer: CustomerDocument,
    password: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, customer.passwordHash);
  }

  async findByIdWithRefreshToken(
    customerId: string,
  ): Promise<CustomerDocument | null> {
    return this.customerModel
      .findById(parseObjectId(customerId, 'customerId'))
      .select('+refreshTokenHash')
      .exec();
  }

  async setRefreshTokenHash(
    customerId: string,
    refreshTokenHash: string | null,
  ): Promise<void> {
    const customer = await this.customerModel
      .findByIdAndUpdate(parseObjectId(customerId, 'customerId'), {
        refreshTokenHash,
      })
      .exec();
    if (!customer) {
      throw new UnauthorizedException();
    }
  }

  async findById(customerId: string): Promise<CustomerDocument> {
    const customer = await this.customerModel
      .findById(parseObjectId(customerId, 'customerId'))
      .exec();
    if (!customer) {
      throw new UnauthorizedException();
    }
    return customer;
  }

  assertNotBlocked(customer: Pick<CustomerDocument, 'isBlocked'>): void {
    if (customer.isBlocked) {
      throw new ForbiddenException('Account is blocked');
    }
  }

  async findAllAdmin(query: ListAdminCustomersQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const filter: QueryFilter<CustomerDocument> = {};

    if (query.isBlocked !== undefined) {
      filter.isBlocked = query.isBlocked;
    }

    const search = query.search?.trim();
    if (search) {
      const regex = { $regex: escapeRegex(search), $options: 'i' };
      filter.$or = [{ fullName: regex }, { mobileNumber: regex }];
    }

    const [items, total] = await Promise.all([
      this.customerModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .exec(),
      this.customerModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map((customer) => this.toAdminCustomer(customer)),
      total,
      page,
      pageSize,
    };
  }

  async findOneAdmin(customerId: string): Promise<AdminCustomer> {
    const customer = await this.customerModel
      .findById(parseObjectId(customerId, 'customerId'))
      .exec();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return this.toAdminCustomer(customer);
  }

  async setBlocked(
    customerId: string,
    isBlocked: boolean,
  ): Promise<AdminCustomer> {
    const update: {
      isBlocked: boolean;
      refreshTokenHash?: null;
    } = { isBlocked };
    if (isBlocked) {
      update.refreshTokenHash = null;
    }

    const customer = await this.customerModel
      .findByIdAndUpdate(
        parseObjectId(customerId, 'customerId'),
        { $set: update },
        { new: true },
      )
      .exec();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return this.toAdminCustomer(customer);
  }

  async getPublicProfile(customerId: string): Promise<PublicCustomer> {
    const customer = await this.findById(customerId);
    this.assertNotBlocked(customer);
    return this.toPublicCustomer(customer);
  }

  async addAddress(
    customerId: string,
    payload: Pick<
      CustomerAddress,
      'phoneNumber' | 'city' | 'mainAddress'
    > &
      Partial<
        Pick<
          CustomerAddress,
          | 'area'
          | 'district'
          | 'additionalDetails'
          | 'buildingNumber'
          | 'floor'
          | 'apartment'
          | 'postalCode'
          | 'latitude'
          | 'longitude'
        >
      >,
  ): Promise<PublicCustomer> {
    const customer = await this.findById(customerId);
    const isFirst = customer.addresses.length === 0;
    customer.addresses.push({
      _id: new Types.ObjectId(),
      phoneNumber: payload.phoneNumber.trim(),
      city: payload.city.trim(),
      area: payload.area?.trim() ?? '',
      district: payload.district?.trim() ?? '',
      mainAddress: payload.mainAddress.trim(),
      additionalDetails: payload.additionalDetails?.trim() ?? '',
      buildingNumber: payload.buildingNumber?.trim() ?? '',
      floor: payload.floor?.trim() ?? '',
      apartment: payload.apartment?.trim() ?? '',
      postalCode: payload.postalCode?.trim() ?? '',
      latitude: payload.latitude,
      longitude: payload.longitude,
      isDefault: isFirst,
    });
    customer.markModified('addresses');
    await customer.save();
    return this.toPublicCustomer(customer);
  }

  async updateAddress(
    customerId: string,
    addressId: string,
    payload: Partial<
      Pick<
        CustomerAddress,
        | 'phoneNumber'
        | 'city'
        | 'area'
        | 'district'
        | 'mainAddress'
        | 'additionalDetails'
        | 'buildingNumber'
        | 'floor'
        | 'apartment'
        | 'postalCode'
        | 'latitude'
        | 'longitude'
      >
    >,
  ): Promise<PublicCustomer> {
    const customer = await this.findById(customerId);
    const address = this.findAddress(customer, addressId);
    const fields = [
      'phoneNumber',
      'city',
      'area',
      'district',
      'mainAddress',
      'additionalDetails',
      'buildingNumber',
      'floor',
      'apartment',
      'postalCode',
    ] as const;
    for (const field of fields) {
      const value = payload[field];
      if (value !== undefined) {
        address[field] = value.trim();
      }
    }
    if (payload.latitude !== undefined) {
      address.latitude = payload.latitude;
    }
    if (payload.longitude !== undefined) {
      address.longitude = payload.longitude;
    }
    customer.markModified('addresses');
    await customer.save();
    return this.toPublicCustomer(customer);
  }

  async removeAddress(
    customerId: string,
    addressId: string,
  ): Promise<PublicCustomer> {
    const customer = await this.findById(customerId);
    const index = customer.addresses.findIndex(
      (entry) => String(entry._id) === addressId,
    );
    if (index === -1) {
      throw new NotFoundException('Address not found');
    }
    const removed = customer.addresses[index];
    customer.addresses.splice(index, 1);
    if (removed.isDefault && customer.addresses.length > 0) {
      customer.addresses[0].isDefault = true;
    }
    customer.markModified('addresses');
    await customer.save();
    return this.toPublicCustomer(customer);
  }

  async setDefaultAddress(
    customerId: string,
    addressId: string,
  ): Promise<PublicCustomer> {
    const customer = await this.findById(customerId);
    const target = this.findAddress(customer, addressId);
    for (const address of customer.addresses) {
      address.isDefault = String(address._id) === String(target._id);
    }
    customer.markModified('addresses');
    await customer.save();
    return this.toPublicCustomer(customer);
  }

  getAddress(customer: CustomerDocument, addressId: string): CustomerAddress {
    return this.findAddress(customer, addressId);
  }

  async clearCart(customerId: string): Promise<void> {
    await this.customerModel
      .findByIdAndUpdate(parseObjectId(customerId, 'customerId'), {
        $set: { cart: [], appliedCoupon: null, discountAmount: 0 },
      })
      .exec();
  }

  private findAddress(
    customer: CustomerDocument,
    addressId: string,
  ): CustomerAddress {
    parseObjectId(addressId, 'addressId');
    const address = customer.addresses.find(
      (entry) => String(entry._id) === addressId,
    );
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  toPublicCustomer(customer: CustomerDocument): PublicCustomer {
    const { firstName, lastName } = splitFullName(customer.fullName);
    return {
      id: customer.id,
      fullName: customer.fullName,
      firstName,
      lastName,
      mobileNumber: customer.mobileNumber,
      phoneNumber: customer.mobileNumber,
      addresses: customer.addresses.map((address) => ({
        id: String(address._id),
        phoneNumber: address.phoneNumber,
        city: address.city,
        area: address.area,
        district: address.district,
        mainAddress: address.mainAddress,
        additionalDetails: address.additionalDetails ?? '',
        buildingNumber: address.buildingNumber ?? '',
        floor: address.floor ?? '',
        apartment: address.apartment ?? '',
        postalCode: address.postalCode ?? '',
        latitude: address.latitude ?? null,
        longitude: address.longitude ?? null,
        isDefault: address.isDefault,
      })),
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    };
  }

  toAdminCustomer(customer: CustomerDocument): AdminCustomer {
    const { firstName, lastName } = splitFullName(customer.fullName);
    return {
      id: customer.id,
      fullName: customer.fullName,
      firstName,
      lastName,
      mobileNumber: customer.mobileNumber,
      isBlocked: Boolean(customer.isBlocked),
      addressesCount: customer.addresses?.length ?? 0,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    };
  }
}

function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}