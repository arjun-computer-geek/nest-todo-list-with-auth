import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RegisterDto, LoginDto } from './dto/auth.dto';
import { User, UserRole } from '../users/schemas/user.schema';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(registerDto: RegisterDto): Promise<{ user: User; accessToken: string }> {
    const existing = await this.usersService.findByEmail(registerDto.email.toLowerCase());
    if (existing) {
      throw new ConflictException('Email already registered');
    }
    const passwordHash = await bcrypt.hash(registerDto.password, 10);
    const user = await this.usersService.createUser({
      email: registerDto.email.toLowerCase(),
      name: registerDto.name,
      passwordHash,
      roles: [UserRole.User],
    });
    const accessToken = await this.signToken(user);
    return { user, accessToken };
  }

  async login(loginDto: LoginDto): Promise<{ user: User; accessToken: string }> {
    const user = await this.usersService.findByEmail(loginDto.email.toLowerCase());
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const valid = await bcrypt.compare(loginDto.password, (user as any).passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const accessToken = await this.signToken(user);
    return { user, accessToken };
  }

  private async signToken(user: User): Promise<string> {
    const payload = { sub: (user as any)._id.toString(), email: user.email, roles: user.roles };
    return await this.jwtService.signAsync(payload, {
      secret: this.config.get<string>('jwtSecret'),
      // jsonwebtoken types are strict about StringValue; allow common strings like '7d'
      expiresIn: (this.config.get<string>('jwtExpiresIn') ?? '7d') as any,
    });
  }
}


