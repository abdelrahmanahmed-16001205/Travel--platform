import { BadRequestException, Body, Controller, Delete, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Itinerary } from './itinerary.schema';

@Controller('activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(@InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>) {}

  private async locate(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Activity not found');
    const itinerary = await this.itineraries.findOne({ 'days.activities._id': id, ownerId: userId });
    if (!itinerary) throw new NotFoundException('Activity not found');
    const day = itinerary.days.find((item) => item.activities.some((activity) => String((activity as typeof activity & { _id: Types.ObjectId })._id) === id));
    if (!day) throw new NotFoundException('Activity not found');
    const activity = day.activities.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === id);
    if (!activity) throw new NotFoundException('Activity not found');
    return { itinerary, day, activity };
  }

  @Patch(':id')
  async edit(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() changes: { name?: string; description?: string; time?: string; cost?: number; images?: string[] }) {
    const { itinerary, activity } = await this.locate(id, user.userId);
    if (changes.cost !== undefined && changes.cost < 0) throw new BadRequestException('Activity cost cannot be negative');
    if (changes.images !== undefined) {
      if (!Array.isArray(changes.images) || changes.images.length > 5) throw new BadRequestException('An activity can have at most 5 images');
    }
    if (changes.name !== undefined) activity.name = changes.name;
    if (changes.description !== undefined) activity.description = changes.description;
    if (changes.time !== undefined) activity.time = changes.time;
    if (changes.cost !== undefined) activity.cost = changes.cost;
    if (changes.images !== undefined) activity.images = changes.images;
    await itinerary.save();
    return activity;
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the activity deletion to continue');
    const { itinerary, day, activity } = await this.locate(id, user.userId);
    const index = day.activities.findIndex((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === id);
    day.activities.splice(index, 1);
    await itinerary.save();
    return day;
  }

  @Post(':id/images')
  async addImages(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() body: { images: string[]; append?: boolean }) {
    const { itinerary, activity } = await this.locate(id, user.userId);
    const images = Array.isArray(body.images) ? body.images : [];
    if (images.length > 5) throw new BadRequestException('An activity can have at most 5 images');
    const next = body.append === false ? images : [...activity.images, ...images];
    if (next.length > 5) throw new BadRequestException('An activity can have at most 5 images');
    activity.images = next;
    await itinerary.save();
    return activity.images;
  }

  @Delete(':id/images/:imageId')
  async removeImage(@Param('id') id: string, @Param('imageId') imageId: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the image deletion to continue');
    const { itinerary, activity } = await this.locate(id, user.userId);
    let index = Number(imageId);
    if (!Number.isInteger(index) || index < 0 || index >= activity.images.length) {
      index = activity.images.indexOf(imageId);
    }
    if (index < 0 || index >= activity.images.length) throw new NotFoundException('Activity image not found');
    activity.images.splice(index, 1);
    await itinerary.save();
    return activity.images;
  }
}