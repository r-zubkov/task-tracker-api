import { UseGuards } from '@nestjs/common';
import { ProfileUpdateGuard } from '../guards/profile-update.guard';

export const ProfileUpdate = (uuid?: string) =>
  UseGuards(new ProfileUpdateGuard(uuid));
