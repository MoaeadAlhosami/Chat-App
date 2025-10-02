import { Router } from 'express';
import { validate } from '../middlewares/validate';
import { registerSchema, loginSchema, refreshSchema } from '../controllers/schemas';
import * as ctrl from '../controllers/authController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.post('/register', validate(registerSchema), (req, res, next) => {
  ctrl.register(req, res).catch(next);
});

router.post('/login', validate(loginSchema), (req, res, next) => {
  ctrl.login(req, res).catch(next);
});

router.post('/refresh', validate(refreshSchema), (req, res, next) => {
  ctrl.refresh(req, res).catch(next);
});


router.get('/me', requireAuth, (req, res, next) => {
  ctrl.me(req as any, res).catch(next);
});

router.post('/logout-all', requireAuth, (req, res, next) => {
  ctrl.logoutAll(req as any, res).catch(next);
});

export default router;
