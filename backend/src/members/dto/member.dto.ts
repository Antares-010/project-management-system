import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectRole, SystemRole } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsUUID } from 'class-validator';

export class AddWorkspaceMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: SystemRole, default: SystemRole.MEMBER })
  @IsOptional()
  @IsEnum(SystemRole)
  role?: SystemRole;
}

export class UpdateWorkspaceMemberRoleDto {
  @ApiProperty({ enum: SystemRole })
  @IsEnum(SystemRole)
  role: SystemRole;
}

export class AddProjectMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: ProjectRole, default: ProjectRole.MEMBER })
  @IsOptional()
  @IsEnum(ProjectRole)
  role?: ProjectRole;
}

export class UpdateProjectMemberRoleDto {
  @ApiProperty({ enum: ProjectRole })
  @IsEnum(ProjectRole)
  role: ProjectRole;
}
