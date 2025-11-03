import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Todo, TodoDocument } from './schemas/todo.schema';
import { CreateTodoDto, UpdateTodoDto } from './dto/todo.dto';

@Injectable()
export class TodosService {
  constructor(
    @InjectModel(Todo.name) private readonly todoModel: Model<TodoDocument>,
  ) {}

  async create(ownerId: string, dto: CreateTodoDto): Promise<Todo> {
    return this.todoModel.create({ ...dto, ownerId: new Types.ObjectId(ownerId) });
  }

  async findAll(ownerId: string): Promise<Todo[]> {
    const ownerObjectId = new Types.ObjectId(ownerId);
    return this.todoModel
      .find({ ownerId: ownerObjectId })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(ownerId: string, id: string): Promise<Todo> {
    const todo = await this.todoModel.findById(id).exec();
    if (!todo) throw new NotFoundException('Todo not found');
    if (todo.ownerId.toString() !== ownerId) throw new ForbiddenException();
    return todo;
  }

  async update(ownerId: string, id: string, dto: UpdateTodoDto): Promise<Todo> {
    const todo = await this.findOne(ownerId, id);
    // Only apply defined fields to avoid overwriting required fields with undefined
    for (const [key, value] of Object.entries(dto)) {
      if (value !== undefined) {
        (todo as any)[key] = value as any;
      }
    }
    await (todo as any).save();
    return todo;
  }

  async remove(ownerId: string, id: string): Promise<void> {
    const todo = await this.findOne(ownerId, id);
    await this.todoModel.deleteOne({ _id: (todo as any)._id }).exec();
  }
}


