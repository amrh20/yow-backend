import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

export function parseObjectId(id: string, label = 'id'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new BadRequestException(`${label} is not a valid id`);
  }

  const objectId = new Types.ObjectId(id);
  if (objectId.toString() !== id) {
    throw new BadRequestException(`${label} is not a valid id`);
  }

  return objectId;
}
