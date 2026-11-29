import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User, UserDocument } from './schemas/user.schema';

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const email = this.configService
      .get<string>('ADMIN_EMAIL', 'admin@yow.test')
      .trim()
      .toLowerCase();
    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      return;
    }

    const password = this.configService.get<string>(
      'ADMIN_PASSWORD',
      'changeme12',
    );
    const firstName = this.configService.get<string>(
      'ADMIN_FIRST_NAME',
      'Admin',
    );
    const lastName = this.configService.get<string>('ADMIN_LAST_NAME', 'User');

    await this.userModel.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      firstName,
      lastName,
    });
    this.logger.log(`Seeded admin user ${email}`);
  }

  async findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+passwordHash')
      .exec();
  }

  async findByIdWithRefreshToken(
    userId: string,
  ): Promise<UserDocument | null> {
    return this.userModel.findById(userId).select('+refreshTokenHash').exec();
  }

  async setRefreshTokenHash(
    userId: string,
    refreshTokenHash: string | null,
  ): Promise<void> {
    const user = await this.userModel
      .findByIdAndUpdate(userId, { refreshTokenHash })
      .exec();
    if (!user) {
      throw new UnauthorizedException();
    }
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new UnauthorizedException();
    }
    return this.toPublicUser(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    const email = dto.email.toLowerCase();
    const existing = await this.userModel
      .findOne({ email, _id: { $ne: userId } })
      .exec();
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const user = await this.userModel
      .findByIdAndUpdate(
        userId,
        { firstName: dto.firstName, lastName: dto.lastName, email },
        { new: true },
      )
      .exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toPublicUser(user);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ success: true }> {
    const user = await this.userModel
      .findById(userId)
      .select('+passwordHash')
      .exec();
    if (!user) {
      throw new UnauthorizedException();
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    return { success: true };
  }

  private toPublicUser(user: UserDocument): PublicUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }
}
