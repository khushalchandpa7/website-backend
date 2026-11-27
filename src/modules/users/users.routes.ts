import { Router } from 'express';
import { validate } from '../../middlewares/validate';
import { usersController } from './users.controller';
import {
  createUserSchema,
  listUsersSchema,
  updateUserSchema,
  userIdParamSchema,
} from './users.schema';

const router = Router();

router.get('/', validate(listUsersSchema), (req, res) => {
  usersController.list(req, res);
});

router.get('/:id', validate(userIdParamSchema), (req, res) => {
  usersController.getById(req as never, res);
});

router.post('/', validate(createUserSchema), (req, res) => {
  usersController.create(req, res);
});

router.patch('/:id', validate(updateUserSchema), (req, res) => {
  usersController.update(req as never, res);
});

router.put('/:id', validate(updateUserSchema), (req, res) => {
  usersController.update(req as never, res);
});

router.delete('/:id', validate(userIdParamSchema), (req, res) => {
  usersController.remove(req as never, res);
});

export const usersRoutes = router;
