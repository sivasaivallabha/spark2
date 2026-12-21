import { Transform } from 'class-transformer';

import {
  IsString,
  IsInt,
  IsArray,
  IsIn,
  Min,
  Max,
  MinLength,
  MaxLength,
  ArrayMaxSize,
  ArrayUnique,
  ValidateIf
} from 'class-validator';

function trimText({ value }: { value: unknown }) {
  return typeof value === 'string'
    ? value.trim()
    : value;
}

export class UpdateProfileDto {

  // Full name
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  fullName?: string;

  // Profile biography
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  bio?: string;

  // Current city
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  city?: string;

  // Occupation
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(100)
  occupation?: string;

  // Educational qualification
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(100)
  education?: string;

  // User interests
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((item: unknown) =>
          typeof item === 'string' ? item.trim() : item
        )
      : value
  )
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(50, { each: true })
  interests?: string[];

  // Relationship preference
  @ValidateIf((_, value) => value !== undefined)
  @IsIn([
    'Friendship',
    'Dating',
    'Serious Relationship',
    'Not Sure Yet'
  ])
  lookingFor?: string;

  // Gender preference
  @ValidateIf((_, value) => value !== undefined)
  @IsIn([
    'Male',
    'Female',
    'Everyone'
  ])
  interestedIn?: string;

  // Minimum preferred age
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(18)
  @Max(100)
  minAge?: number;

  // Maximum preferred age
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(18)
  @Max(100)
  maxAge?: number;
}