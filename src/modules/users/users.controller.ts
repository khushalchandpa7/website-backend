import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import { CreateUserInput, ListUsersQuery, UpdateUserInput } from './users.schema';
import { usersService } from './users.service';

export class UsersController {
  /**
   * GET /api/v1/users
   */
  list(req: Request, res: Response): void {
    const query = req.query as unknown as ListUsersQuery;
    const users = usersService.listUsers({
      search: query.search,
      role: query.role,
      isVerified: query.isVerified,
    });

    sendSuccess(res, 200, {
      users,
      total: users.length,
    });
  }

  /**
   * GET /api/v1/users/:id
   */
  getById(req: Request<{ id: string }>, res: Response): void {
    const user = usersService.getUserById(req.params.id);
    sendSuccess(res, 200, { user });
  }

  /**
   * POST /api/v1/users
   */
  create(req: Request<unknown, unknown, CreateUserInput>, res: Response): void {
    const user = usersService.createUser(req.body);
    sendSuccess(res, 201, { user }, 'User created');
  }

  /**
   * PATCH /api/v1/users/:id & PUT /api/v1/users/:id
   */
  update(req: Request<{ id: string }, unknown, UpdateUserInput>, res: Response): void {
    const user = usersService.updateUser(req.params.id, req.body);
    sendSuccess(res, 200, { user }, 'User updated');
  }

  /**
   * DELETE /api/v1/users/:id
   */
  remove(req: Request<{ id: string }>, res: Response): void {
    usersService.deleteUser(req.params.id);
    sendSuccess(res, 200, { deletedId: req.params.id }, 'User deleted');
  }
}

export const usersController = new UsersController();
