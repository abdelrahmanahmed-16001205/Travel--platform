import { BadRequestException, Body, Controller, Delete, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Itinerary } from './itinerary.schema';

@Controller('budgets')
@UseGuards(JwtAuthGuard)
export class BudgetsController {
  constructor(@InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>) {}

  private async locate(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Budget entry not found');
    const itinerary = await this.itineraries.findOne({ 'days.budget._id': id, ownerId: userId });
    if (!itinerary) throw new NotFoundException('Budget entry not found');
    const day = itinerary.days.find((item) => item.budget.some((entry) => String((entry as typeof entry & { _id: Types.ObjectId })._id) === id));
    if (!day) throw new NotFoundException('Budget entry not found');
    const entry = day.budget.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === id);
    if (!entry) throw new NotFoundException('Budget entry not found');
    return { itinerary, day, entry };
  }

  @Patch(':id')
  async edit(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() changes: { category?: string; amount?: number; currency?: string }) {
    const { itinerary, entry } = await this.locate(id, user.userId);
    if (changes.amount !== undefined && (typeof changes.amount !== 'number' || changes.amount < 0)) throw new BadRequestException('Enter a valid amount');
    if (changes.category !== undefined) entry.category = changes.category;
    if (changes.amount !== undefined) entry.amount = changes.amount;
    if (changes.currency !== undefined) entry.currency = changes.currency.trim().toUpperCase();
    await itinerary.save();
    return entry;
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the budget entry deletion to continue');
    const { itinerary, day, entry } = await this.locate(id, user.userId);
    const index = day.budget.findIndex((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === id);
    day.budget.splice(index, 1);
    await itinerary.save();
    return day.budget;
  }
}