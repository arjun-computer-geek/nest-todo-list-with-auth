## NestJS: Line-by-line walkthrough of this project

Below are the key files with explanations to help you understand how a real-world NestJS app is structured. Read alongside the source for best effect.

### src/main.ts
```1:200:src/main.ts
import { NestFactory } from '@nestjs/core'; // Bootstraps the Nest application
import { AppModule } from './app.module'; // Root module of the app
import { ValidationPipe } from '@nestjs/common'; // Global validation for DTOs
import { ConfigService } from '@nestjs/config'; // Access environment config

async function bootstrap() {
  const app = await NestFactory.create(AppModule); // Create the Nest app from AppModule
  const config = app.get(ConfigService); // Retrieve config service from DI container

  app.enableCors({ // Allow browser apps to call the API
    origin: config.get<string>('corsOrigin'), // Allowed origin, from env
    credentials: true, // Include credentials if needed
  });

  app.useGlobalPipes( // Apply class-validator pipes globally
    new ValidationPipe({
      whitelist: true, // Strip unknown properties
      forbidNonWhitelisted: true, // Reject requests with unknown properties
      transform: true, // Transform primitives and payloads into DTO instances
    }),
  );

  await app.listen(config.get<number>('port') ?? 3000); // Start HTTP server
}
bootstrap(); // Run the bootstrap function
```

### src/app.module.ts
```1:200:src/app.module.ts
import { Module } from '@nestjs/common'; // Declares a Nest module
import { ConfigModule, ConfigService } from '@nestjs/config'; // Env configuration support
import configuration from './config/configuration'; // Our configuration factory
import { validate } from './config/validation'; // Env validation using class-validator
import { MongooseModule } from '@nestjs/mongoose'; // MongoDB integration
import { AppController } from './app.controller'; // Example controller
import { AppService } from './app.service'; // Example service
import { UsersModule } from './users/users.module'; // Users module (User model + service)
import { AuthModule } from './auth/auth.module'; // Auth module (JWT, login/register)
import { TodosModule } from './todos/todos.module'; // Todos module (CRUD)

@Module({
  imports: [
    ConfigModule.forRoot({ // Load env as a global module
      isGlobal: true,
      load: [configuration], // Provide computed config values
      validate, // Validate env vars at startup
    }),
    MongooseModule.forRootAsync({ // Configure MongoDB connection
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('mongodbUri'), // Read from env
      }),
    }),
    UsersModule,
    AuthModule,
    TodosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

### src/config/configuration.ts
```1:200:src/config/configuration.ts
export default () => ({ // Returns an object of config values
  port: parseInt(process.env.PORT ?? '3000', 10), // Server port
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/nest_todo_app', // Mongo URI
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me', // JWT signing secret
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d', // JWT expiry
  corsOrigin: process.env.CORS_ORIGIN ?? '*', // Allowed CORS origin(s)
});
```

### src/config/validation.ts
```1:200:src/config/validation.ts
import { plainToInstance } from 'class-transformer'; // Transform plain objects into classes
import { IsOptional, IsString, validateSync } from 'class-validator'; // Validate env vars

class EnvironmentVariables { // A class describing env variables
  @IsString()
  @IsOptional()
  PORT?: string;

  @IsString()
  MONGODB_URI!: string; // Required: Mongo connection

  @IsString()
  JWT_SECRET!: string; // Required: JWT secret

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN?: string; // Optional: JWT expiry

  @IsString()
  @IsOptional()
  CORS_ORIGIN?: string; // Optional: CORS origin

  @IsString()
  @IsOptional()
  NODE_ENV?: string; // Optional: environment name
}

export function validate(config: Record<string, unknown>) { // Validate at boot
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(validatedConfig, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(errors.toString()); // Crash early if invalid
  }
  return validatedConfig; // Return validated config
}
```

### src/users/schemas/user.schema.ts
```1:200:src/users/schemas/user.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose'; // Mongoose schema decorators
import { Document } from 'mongoose'; // Base mongoose document

export type UserDocument = User & Document; // Typing convenience

export enum UserRole { // User roles for authorization
  User = 'user',
  Admin = 'admin',
}

@Schema({ timestamps: true }) // Adds createdAt/updatedAt
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email!: string; // User email

  @Prop({ required: true })
  name!: string; // Display name

  @Prop({ required: true })
  passwordHash!: string; // Bcrypt hashed password

  @Prop({ type: [String], enum: Object.values(UserRole), default: [UserRole.User] })
  roles!: UserRole[]; // Roles assigned to user
}

export const UserSchema = SchemaFactory.createForClass(User); // Build schema
```

### src/users/users.module.ts and users.service.ts
```1:200:src/users/users.module.ts
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema';
import { UsersService } from './users.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema }, // Register User model
    ]),
  ],
  providers: [UsersService],
  exports: [UsersService], // Allow other modules (Auth) to use it
})
export class UsersModule {}
```

```1:200:src/users/users.service.ts
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument, UserRole } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>, // Inject User model
  ) {}

  async createUser(params: { email: string; name: string; passwordHash: string; roles?: UserRole[]; }): Promise<User> {
    const created = await this.userModel.create({ // Insert a user document
      email: params.email,
      name: params.name,
      passwordHash: params.passwordHash,
      roles: params.roles ?? [UserRole.User],
    });
    return created;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email }).exec(); // Query by email
  }

  async findById(id: string): Promise<User | null> {
    return this.userModel.findById(id).exec(); // Query by id
  }
}
```

### src/auth
```1:200:src/auth/dto/auth.dto.ts
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator'; // DTO validation

export class RegisterDto {
  @IsEmail() email!: string; // Must be an email
  @IsString() @IsNotEmpty() name!: string; // Required name
  @IsString() @MinLength(6) password!: string; // Min 6 password
}

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(6) password!: string;
}
```

```1:200:src/auth/auth.service.ts
import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common'; // Exceptions & DI
import { UsersService } from '../users/users.service'; // Data access
import * as bcrypt from 'bcrypt'; // Password hashing
import { JwtService } from '@nestjs/jwt'; // Issue JWTs
import { ConfigService } from '@nestjs/config'; // Read JWT config
import { RegisterDto, LoginDto } from './dto/auth.dto'; // DTOs
import { User, UserRole } from '../users/schemas/user.schema'; // Types

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(registerDto: RegisterDto): Promise<{ user: User; accessToken: string }> {
    const existing = await this.usersService.findByEmail(registerDto.email.toLowerCase());
    if (existing) throw new ConflictException('Email already registered'); // Unique email
    const passwordHash = await bcrypt.hash(registerDto.password, 10); // Hash password
    const user = await this.usersService.createUser({
      email: registerDto.email.toLowerCase(),
      name: registerDto.name,
      passwordHash,
      roles: [UserRole.User],
    });
    const accessToken = await this.signToken(user); // Return token to client
    return { user, accessToken };
  }

  async login(loginDto: LoginDto): Promise<{ user: User; accessToken: string }> {
    const user = await this.usersService.findByEmail(loginDto.email.toLowerCase());
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const valid = await bcrypt.compare(loginDto.password, (user as any).passwordHash); // Verify password
    if (!valid) throw new UnauthorizedException('Invalid credentials');
    const accessToken = await this.signToken(user);
    return { user, accessToken };
  }

  private async signToken(user: User): Promise<string> { // Build JWT
    const payload = { sub: (user as any)._id.toString(), email: user.email, roles: user.roles };
    return await this.jwtService.signAsync(payload, {
      secret: this.config.get<string>('jwtSecret'),
      expiresIn: this.config.get<string>('jwtExpiresIn') ?? '7d',
    });
  }
}
```

```1:200:src/auth/auth.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

@Controller('auth') // Routes under /auth
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register') // POST /auth/register
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login') // POST /auth/login
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
}
```

```1:200:src/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [UsersModule, PassportModule, JwtModule.register({})], // Register passport/jwt
  providers: [AuthService, JwtStrategy], // Provide services/strategies
  controllers: [AuthController], // Expose routes
  exports: [AuthService],
})
export class AuthModule {}
```

```1:200:src/auth/jwt.strategy.ts
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

export type JwtPayload = { sub: string; email: string; roles: string[] }; // Token payload

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), // Read Bearer token
      ignoreExpiration: false, // Enforce expiration
      secretOrKey: config.get<string>('jwtSecret'), // Verify with secret
    });
  }

  async validate(payload: JwtPayload) { // Attaches to req.user
    return payload;
  }
}
```

```1:200:src/auth/jwt-auth.guard.ts
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {} // Guard for protected routes
```

```1:200:src/auth/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles'; // Metadata key
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles); // Decorator
```

```1:200:src/auth/roles.guard.ts
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true; // No roles required
    const request = context.switchToHttp().getRequest();
    const user = request.user as { roles?: string[] } | undefined;
    if (!user?.roles) return false; // Not logged in / no roles
    return requiredRoles.some((role) => user.roles!.includes(role)); // Check intersection
  }
}
```

### src/todos
```1:200:src/todos/schemas/todo.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type TodoDocument = Todo & Document;

@Schema({ timestamps: true })
export class Todo {
  @Prop({ required: true }) title!: string; // Required title
  @Prop() description?: string; // Optional description
  @Prop({ default: false }) completed!: boolean; // Completion flag
  @Prop({ type: Types.ObjectId, ref: 'User', index: true, required: true }) ownerId!: Types.ObjectId; // Owner
}

export const TodoSchema = SchemaFactory.createForClass(Todo);
```

```1:200:src/todos/dto/todo.dto.ts
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTodoDto {
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsOptional() @MaxLength(1000) description?: string;
}

export class UpdateTodoDto {
  @IsString() @IsOptional() @MaxLength(120) title?: string;
  @IsString() @IsOptional() @MaxLength(1000) description?: string;
  @IsBoolean() @IsOptional() completed?: boolean;
}
```

```1:200:src/todos/todos.service.ts
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Todo, TodoDocument } from './schemas/todo.schema';
import { CreateTodoDto, UpdateTodoDto } from './dto/todo.dto';

@Injectable()
export class TodosService {
  constructor(@InjectModel(Todo.name) private readonly todoModel: Model<TodoDocument>) {}

  async create(ownerId: string, dto: CreateTodoDto): Promise<Todo> {
    return this.todoModel.create({ ...dto, ownerId: new Types.ObjectId(ownerId) }); // Insert todo
  }

  async findAll(ownerId: string): Promise<Todo[]> {
    return this.todoModel.find({ ownerId }).sort({ createdAt: -1 }).exec(); // List by owner
  }

  async findOne(ownerId: string, id: string): Promise<Todo> {
    const todo = await this.todoModel.findById(id).exec(); // Find by id
    if (!todo) throw new NotFoundException('Todo not found'); // 404 if missing
    if (todo.ownerId.toString() !== ownerId) throw new ForbiddenException(); // Ownership check
    return todo;
  }

  async update(ownerId: string, id: string, dto: UpdateTodoDto): Promise<Todo> {
    const todo = await this.findOne(ownerId, id); // Ownership enforced
    Object.assign(todo, dto); // Apply partial update
    await (todo as any).save(); // Persist
    return todo;
  }

  async remove(ownerId: string, id: string): Promise<void> {
    const todo = await this.findOne(ownerId, id);
    await this.todoModel.deleteOne({ _id: (todo as any)._id }).exec(); // Delete
  }
}
```

```1:200:src/todos/todos.controller.ts
import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { TodosService } from './todos.service';
import { CreateTodoDto, UpdateTodoDto } from './dto/todo.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard) // All routes require a valid JWT
@Controller('todos')
export class TodosController {
  constructor(private readonly todosService: TodosService) {}

  @Get() list(@Req() req: any) { return this.todosService.findAll(req.user.sub); } // GET /todos
  @Post() create(@Req() req: any, @Body() dto: CreateTodoDto) { return this.todosService.create(req.user.sub, dto); } // POST /todos
  @Get(':id') get(@Req() req: any, @Param('id') id: string) { return this.todosService.findOne(req.user.sub, id); } // GET /todos/:id
  @Patch(':id') update(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateTodoDto) { return this.todosService.update(req.user.sub, id, dto); } // PATCH /todos/:id
  @Delete(':id') remove(@Req() req: any, @Param('id') id: string) { return this.todosService.remove(req.user.sub, id); } // DELETE /todos/:id
}
```

---

### How to run

- Set environment variables (`PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`).
- Start MongoDB locally or use Atlas.
- Run `yarn start:dev`.
- Test auth:
  - POST `/auth/register` with `{ email, name, password }`
  - POST `/auth/login` with `{ email, password }` -> receive `{ accessToken }`
  - Use `Authorization: Bearer <token>` for `/todos` endpoints.


