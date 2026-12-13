import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';

import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            register: jest.fn(),
            login: jest.fn(),
            personaLogin: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('reports UAT mode from the UAT_MODE setting', () => {
    const original = process.env.UAT_MODE;
    process.env.UAT_MODE = 'true';
    expect(controller.getUatStatus()).toEqual({ uat_mode: true });
    delete process.env.UAT_MODE;
    expect(controller.getUatStatus()).toEqual({ uat_mode: false });
    if (original !== undefined) process.env.UAT_MODE = original;
  });
});
