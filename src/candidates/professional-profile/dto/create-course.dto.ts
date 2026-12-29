import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateCourseTranslationDto } from './create-course-translation.dto';

export class CreateCourseDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ArrayUnique((translation: CreateCourseTranslationDto) => translation.locale)
  @ValidateNested({ each: true })
  @Type(() => CreateCourseTranslationDto)
  translations: CreateCourseTranslationDto[];
}
