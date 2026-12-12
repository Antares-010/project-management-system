import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCommentDto {
  @ApiProperty({ example: 'Updated unit tests for token rotation.' })
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  content: string;
}

export class UpdateCommentDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  content: string;
}
