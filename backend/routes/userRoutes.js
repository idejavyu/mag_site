import { Router } from 'express';
import { createUser, getAllUsers, updateUser, deleteUser} from '../controllers/userController.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();

router.post('/', requireAdmin, createUser);
router.get('/', requireAdmin, getAllUsers);
router.patch('/:id', requireAdmin, updateUser);
router.delete('/:id', requireAdmin, deleteUser);

export default router;