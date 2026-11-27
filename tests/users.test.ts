import request from 'supertest';
import { app } from '../src/app';

describe('Users CRUD API Tests (/api/v1/users)', () => {
  it('GET /api/v1/users returns pre-seeded users', async () => {
    const res = await request(app).get('/api/v1/users');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.total).toBe(3);
    expect(res.body.data.users).toHaveLength(3);
  });

  it('GET /api/v1/users supports search, role, and isVerified filters', async () => {
    const bySearch = await request(app).get('/api/v1/users?search=alice');
    expect(bySearch.status).toBe(200);
    expect(bySearch.body.data.total).toBe(1);
    expect(bySearch.body.data.users[0].email).toBe('alice@example.com');

    const byRole = await request(app).get('/api/v1/users?role=admin');
    expect(byRole.status).toBe(200);
    expect(byRole.body.data.total).toBe(1);

    const byVerified = await request(app).get('/api/v1/users?isVerified=false');
    expect(byVerified.status).toBe(200);
    expect(byVerified.body.data.total).toBe(1);
    expect(byVerified.body.data.users[0].email).toBe('charlie@example.com');
  });

  it('GET /api/v1/users/:id returns single user or 404', async () => {
    const found = await request(app).get('/api/v1/users/user_1');
    expect(found.status).toBe(200);
    expect(found.body.data.user.name).toBe('Alice Johnson');

    const missing = await request(app).get('/api/v1/users/nonexistent');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('POST /api/v1/users creates a new user and rejects duplicate email', async () => {
    const createRes = await request(app).post('/api/v1/users').send({
      name: 'Diana Prince',
      email: 'diana@example.com',
      phone: '+15550104',
      role: 'user',
      isVerified: true,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.user.email).toBe('diana@example.com');
    expect(createRes.body.data.user.id).toBeDefined();

    const dupRes = await request(app).post('/api/v1/users').send({
      name: 'Diana Duplicate',
      email: 'diana@example.com',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('USER_ALREADY_EXISTS');
  });

  it('PATCH /api/v1/users/:id and PUT /api/v1/users/:id update user', async () => {
    const patchRes = await request(app).patch('/api/v1/users/user_2').send({
      name: 'Bob Updated',
      isVerified: false,
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.name).toBe('Bob Updated');
    expect(patchRes.body.data.user.isVerified).toBe(false);

    const putRes = await request(app).put('/api/v1/users/user_2').send({
      role: 'admin',
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.user.role).toBe('admin');
  });

  it('DELETE /api/v1/users/:id deletes user', async () => {
    const delRes = await request(app).delete('/api/v1/users/user_3');
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedId).toBe('user_3');

    const checkRes = await request(app).get('/api/v1/users/user_3');
    expect(checkRes.status).toBe(404);
  });
});
