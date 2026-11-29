import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  PaginationQueryDto,
  resolvePagination,
} from '../common/dto/pagination-query.dto';
import { parseObjectId } from '../common/utils/object-id';
import {
  Notification,
  NotificationDocument,
  NotificationType,
} from './schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async createNewOrder(order: { id: string; orderNumber: string }) {
    const notification = await this.notificationModel.create({
      title: 'New order',
      message: `New Order #${order.orderNumber} received`,
      type: NotificationType.NewOrder,
      isRead: false,
      orderId: new Types.ObjectId(order.id),
    });
    return this.toResponse(notification);
  }

  async findAll(query: PaginationQueryDto) {
    const { page, pageSize, skip } = resolvePagination(query);
    const [items, total] = await Promise.all([
      this.notificationModel
        .find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .exec(),
      this.notificationModel.countDocuments().exec(),
    ]);

    return {
      items: items.map((item) => this.toResponse(item)),
      page,
      pageSize,
      total,
    };
  }

  async markRead(id: string) {
    const notification = await this.notificationModel
      .findByIdAndUpdate(
        parseObjectId(id, 'notificationId'),
        { isRead: true },
        { new: true },
      )
      .exec();
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    return this.toResponse(notification);
  }

  async markAllRead() {
    const result = await this.notificationModel
      .updateMany({ isRead: false }, { isRead: true })
      .exec();
    return { updated: result.modifiedCount };
  }

  private toResponse(notification: NotificationDocument) {
    return {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      isRead: notification.isRead,
      orderId: notification.orderId ? String(notification.orderId) : null,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
    };
  }
}
