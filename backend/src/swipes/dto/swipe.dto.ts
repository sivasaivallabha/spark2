import {
  IsUUID,
  IsNotEmpty
} from 'class-validator';

export class SwipeDto {

  @IsNotEmpty({
    message: 'Receiver ID is required'
  })
  @IsUUID('4', {
    message: 'Invalid receiver profile ID'
  })
  receiverId!: string;

}