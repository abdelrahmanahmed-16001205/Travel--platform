import { IsBoolean, IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'Nour Hassan' })
  @IsString() @MinLength(1) name: string;
  @ApiProperty({ example: 'traveller@example.com' })
  @IsEmail() email: string;
  @ApiProperty({ example: 'Passw0rd123', description: '8+ characters with at least one letter and one number' })
  @IsString() @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/)
  password: string;
  @ApiProperty({ example: true })
  @IsBoolean() termsAccepted: boolean;
}

export class LoginDto {
  @ApiProperty({ example: 'traveller@example.com' })
  @IsEmail() email: string;
  @ApiProperty({ example: 'Passw0rd123' })
  @IsString() password: string;
}

export class ChangePasswordDto {
  @IsString() currentPassword: string;
  @IsString() @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/)
  newPassword: string;
}

export class UpdateProfileDto {
  @IsOptional() @IsString() @MinLength(1) name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() @Matches(/^[A-Z]{3}$/) preferredCurrency?: string;
}

export class VerifyEmailDto {
  @IsString() @MinLength(20) token: string;
}

export class ForgotPasswordDto {
  @IsEmail() email: string;
}

export class ResetPasswordWithTokenDto {
  @IsString() @MinLength(20) token: string;
  @IsString() @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/)
  newPassword: string;
}
