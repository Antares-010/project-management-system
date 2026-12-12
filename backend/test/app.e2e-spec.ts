import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Project Management System API (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let managerToken: string;
  let memberToken: string;
  let memberRefreshToken: string;
  let createdWorkspaceId: string;
  let createdProjectId: string;
  let createdTaskId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 without auth', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('blocks unauthenticated access to protected routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/dashboard').expect(401);
  });

  it('logs in seeded Admin, Manager, and Member accounts', async () => {
    const [adminRes, managerRes, memberRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'admin@pms.dev', password: 'Password123!' })
        .expect(200),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'manager@pms.dev', password: 'Password123!' })
        .expect(200),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'member@pms.dev', password: 'Password123!' })
        .expect(200),
    ]);

    adminToken = adminRes.body.data.accessToken;
    managerToken = managerRes.body.data.accessToken;
    memberToken = memberRes.body.data.accessToken;
    memberRefreshToken = memberRes.body.data.refreshToken;
    expect(adminToken).toBeTruthy();
    expect(managerToken).toBeTruthy();
    expect(memberToken).toBeTruthy();
  });

  it('rotates refresh token on POST /api/v1/auth/refresh', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: memberRefreshToken })
      .expect(200);

    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).not.toBe(memberRefreshToken);
    memberToken = res.body.data.accessToken;
  });

  it('enforces RBAC on Admin endpoints (403 for Member, 200 for Admin)', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);

    const adminUsers = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Array.isArray(adminUsers.body.data)).toBe(true);
  });

  it('enforces Workspace & Project & Task lifecycle with RBAC', async () => {
    // Member cannot create workspace
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Unauthorized WS' })
      .expect(403);

    // Manager creates workspace
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'E2E QA Workspace' })
      .expect(201);
    createdWorkspaceId = wsRes.body.data.id;

    // Manager creates project
    const projRes = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workspaceId: createdWorkspaceId,
        name: 'E2E Delivery',
        key: 'E2E',
      })
      .expect(201);
    createdProjectId = projRes.body.data.id;

    // Add seeded member to project
    await request(app.getHttpServer())
      .post(`/api/v1/projects/${createdProjectId}/members`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ email: 'member@pms.dev', role: 'MEMBER' })
      .expect(201);

    const memberMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    // Manager creates and assigns task to member
    const taskRes = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        projectId: createdProjectId,
        title: 'Verify integration pipeline',
        priority: 'HIGH',
        assigneeId: memberMe.body.data.id,
      })
      .expect(201);
    createdTaskId = taskRes.body.data.id;
    expect(taskRes.body.data.code).toBe('E2E-1');

    // Member cannot change task title (403), but CAN move own task status (200)
    await request(app.getHttpServer())
      .patch(`/api/v1/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ title: 'Hijacked title' })
      .expect(403);

    const moved = await request(app.getHttpServer())
      .patch(`/api/v1/tasks/${createdTaskId}/move`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ status: 'DONE', position: 1000 })
      .expect(200);
    expect(moved.body.data.status).toBe('DONE');

    // Cleanup test workspace project & workspace
    await request(app.getHttpServer())
      .delete(`/api/v1/projects/${createdProjectId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${createdWorkspaceId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
  });
});
