import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserRole } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async createUser(params: {
    email: string;
    name: string;
    passwordHash: string;
    roles?: UserRole[];
  }): Promise<User> {
    const created = await this.userModel.create({
      email: params.email,
      name: params.name,
      passwordHash: params.passwordHash,
      roles: params.roles ?? [UserRole.User],
    });
    return created;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email }).exec();
  }

  async findById(id: string): Promise<User | null> {
    return this.userModel.findById(id).exec();
  }
}


