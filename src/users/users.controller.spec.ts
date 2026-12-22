import { Test, TestingModule } from '@nestjs/testing';

import { UserRole, UserStatus } from '../../generated/prisma/enums';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: {
    getMe: jest.Mock;
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  const timestamps = {
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  };

  const expectedUserResponse = <T extends object>(user: T) => ({
    ...user,
    role: undefined,
    status: undefined,
    createdAt: timestamps.createdAt.toISOString(),
    updatedAt: timestamps.updatedAt.toISOString(),
  });

  type ControllerRequest = Parameters<UsersController['getMe']>[0];

  beforeEach(async () => {
    usersService = {
      getMe: jest.fn(),
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: usersService,
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getMe', () => {
    it('passes the authenticated user id to the service', async () => {
      const req = {
        user: {
          id: 'user-1',
          email: 'user@example.com',
          role: UserRole.CANDIDATE,
          status: UserStatus.ACTIVE,
        },
      } as ControllerRequest;

      const result = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'Test',
        lastName: 'User',
        isDemo: false,
        ...timestamps,
      };

      usersService.getMe.mockResolvedValue(result);

      await expect(controller.getMe(req)).resolves.toEqual(expectedUserResponse(result));

      expect(usersService.getMe).toHaveBeenCalledWith('user-1');
    });
  });

  describe('create', () => {
    it('passes the DTO to the service', async () => {
      const dto = {
        email: 'user@example.com',
        password: 'password',
        firstName: 'Test',
        lastName: 'User',
        role: UserRole.CANDIDATE,
        status: UserStatus.ACTIVE,
      };

      const result = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'Test',
        lastName: 'User',
        ...timestamps,
      };

      usersService.create.mockResolvedValue(result);

      await expect(controller.create(dto)).resolves.toEqual(expectedUserResponse(result));

      expect(usersService.create).toHaveBeenCalledWith(dto);
    });
  });

  describe('findAll', () => {
    it('calls the service', async () => {
      const result = [
        {
          id: 'user-1',
          email: 'user@example.com',
          firstName: 'Test',
          lastName: 'User',
          ...timestamps,
        },
      ];

      usersService.findAll.mockResolvedValue(result);

      await expect(controller.findAll()).resolves.toEqual(result.map(expectedUserResponse));

      expect(usersService.findAll).toHaveBeenCalledWith();
    });
  });

  describe('findOne', () => {
    it('passes id, authenticated user id and role to the service', async () => {
      const req = {
        user: {
          id: 'user-1',
          email: 'user@example.com',
          role: UserRole.CANDIDATE,
          status: UserStatus.ACTIVE,
        },
      } as ControllerRequest;

      const result = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'Test',
        lastName: 'User',
        ...timestamps,
      };

      usersService.findOne.mockResolvedValue(result);

      await expect(controller.findOne('user-1', req)).resolves.toEqual(expectedUserResponse(result));

      expect(usersService.findOne).toHaveBeenCalledWith(
        'user-1',
        'user-1',
        UserRole.CANDIDATE,
      );
    });
  });

  describe('update', () => {
    it('passes id, DTO, authenticated user id and role to the service', async () => {
      const req = {
        user: {
          id: 'user-1',
          email: 'user@example.com',
          role: UserRole.CANDIDATE,
          status: UserStatus.ACTIVE,
        },
      } as ControllerRequest;

      const dto = {
        firstName: 'Updated',
        lastName: 'User',
      };

      const result = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'Updated',
        lastName: 'User',
        ...timestamps,
      };

      usersService.update.mockResolvedValue(result);

      await expect(controller.update('user-1', dto, req)).resolves.toEqual(
        expectedUserResponse(result),
      );

      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        dto,
        'user-1',
        UserRole.CANDIDATE,
      );
    });
  });

  describe('remove', () => {
    it('passes id, authenticated user id and role to the service', async () => {
      const req = {
        user: {
          id: 'admin-1',
          email: 'admin@example.com',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        },
      } as ControllerRequest;

      const result = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'Test',
        lastName: 'User',
      };

      usersService.remove.mockResolvedValue(result);

      await expect(controller.remove('user-1', req)).resolves.toEqual(result);

      expect(usersService.remove).toHaveBeenCalledWith(
        'user-1',
        'admin-1',
        UserRole.ADMIN,
      );
    });
  });
});
