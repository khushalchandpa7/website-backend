import { LocalUser, memoryStore, UserRole } from '../../store/memory.store';
import { AppError } from '../../utils/AppError';
import { CreateUserInput, UpdateUserInput } from './users.schema';

export class UsersService {
  listUsers(filters?: { search?: string; role?: UserRole; isVerified?: boolean }): LocalUser[] {
    return memoryStore.listUsers(filters);
  }

  getUserById(id: string): LocalUser {
    const user = memoryStore.findUserById(id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', `User with id "${id}" not found`);
    }
    return user;
  }

  createUser(input: CreateUserInput): LocalUser {
    const existing = memoryStore.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'USER_ALREADY_EXISTS', 'A user with this email already exists');
    }

    return memoryStore.createUser(input);
  }

  updateUser(id: string, input: UpdateUserInput): LocalUser {
    const existing = memoryStore.findUserById(id);
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', `User with id "${id}" not found`);
    }

    if (input.email && input.email !== existing.email) {
      const duplicate = memoryStore.findUserByEmail(input.email);
      if (duplicate && duplicate.id !== id) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'A user with this email already exists');
      }
    }

    const updated = memoryStore.updateUser(id, input);
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', `User with id "${id}" not found`);
    }
    return updated;
  }

  deleteUser(id: string): void {
    const deleted = memoryStore.deleteUser(id);
    if (!deleted) {
      throw new AppError(404, 'USER_NOT_FOUND', `User with id "${id}" not found`);
    }
  }
}

export const usersService = new UsersService();
