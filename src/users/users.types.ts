import type { UserRole, UserStatus } from '../../generated/prisma/enums';

export interface UserBase {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: UserStatus;
}

export interface User extends UserBase {
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile extends User {
  isDemo: boolean;
}
