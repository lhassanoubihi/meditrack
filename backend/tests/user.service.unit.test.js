const mongoose = require('mongoose');
const { User } = require('../src/models/User.model');
const userService = require('../src/services/user.service');
const userController = require('../src/controllers/user.controller');

const VALID_ID = new mongoose.Types.ObjectId().toString();
const OTHER_ID = new mongoose.Types.ObjectId().toString();

function makeUserDoc(overrides = {}) {
  return {
    _id: VALID_ID,
    firstName: 'Salma',
    lastName: 'Bennani',
    email: 'salma@meditrack.ma',
    role: 'pharmacien',
    phone: '+212600000001',
    specialite: '',
    isActive: true,
    save: jest.fn().mockResolvedValue(true),
    toObject() {
      return {
        _id: this._id,
        firstName: this.firstName,
        lastName: this.lastName,
        email: this.email,
        role: this.role,
        phone: this.phone,
        specialite: this.specialite,
        isActive: this.isActive
      };
    },
    ...overrides
  };
}

describe('US-32-T1 — Tests unitaires user.service & user.controller', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('userService.listUsers', () => {
    it('filters by role, isActive and search with pagination', async () => {
      const fakeUsers = [makeUserDoc()];
      const chain = {
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue(fakeUsers)
      };
      jest.spyOn(User, 'find').mockReturnValue(chain);
      jest.spyOn(User, 'countDocuments').mockResolvedValue(1);

      const res = await userService.listUsers({
        role: 'pharmacien',
        isActive: 'true',
        search: 'Salma',
        page: '2',
        limit: '10'
      });

      expect(User.find).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'pharmacien',
          isActive: true,
          $or: expect.any(Array)
        })
      );
      expect(chain.skip).toHaveBeenCalledWith(10);
      expect(chain.limit).toHaveBeenCalledWith(10);
      expect(res.users).toHaveLength(1);
      expect(res.pagination).toEqual({ page: 2, limit: 10, total: 1, totalPages: 1 });
    });

    it('handles isActive=false filter', async () => {
      const chain = {
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue([])
      };
      jest.spyOn(User, 'find').mockReturnValue(chain);
      jest.spyOn(User, 'countDocuments').mockResolvedValue(0);

      await userService.listUsers({ isActive: 'false' });
      expect(User.find).toHaveBeenCalledWith({ isActive: false });
    });
  });

  describe('userService.getUserById', () => {
    it('throws 400 on invalid ObjectId', async () => {
      await expect(userService.getUserById('not-an-id')).rejects.toMatchObject({
        statusCode: 400
      });
    });

    it('throws 404 when user does not exist', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(null);
      await expect(userService.getUserById(VALID_ID)).rejects.toMatchObject({
        statusCode: 404
      });
    });

    it('returns sanitized user when found', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeUserDoc());
      const user = await userService.getUserById(VALID_ID);
      expect(user.email).toBe('salma@meditrack.ma');
    });
  });

  describe('userService.createStaffUser', () => {
    it('throws 400 with validation errors on invalid payload', async () => {
      await expect(
        userService.createStaffUser({
          firstName: 'A',
          lastName: 'B',
          email: 'bad-email',
          password: 'weak',
          role: 'unknown'
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 409 when email already exists', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(makeUserDoc());
      await expect(
        userService.createStaffUser({
          firstName: 'Salma',
          lastName: 'Bennani',
          email: 'salma@meditrack.ma',
          password: 'Strong@Password1',
          role: 'pharmacien'
        })
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('userService.updateUser', () => {
    it('throws 400 on invalid id and 404 when missing', async () => {
      await expect(userService.updateUser('bad', {})).rejects.toMatchObject({ statusCode: 400 });
      jest.spyOn(User, 'findById').mockResolvedValue(null);
      await expect(userService.updateUser(VALID_ID, {})).rejects.toMatchObject({ statusCode: 404 });
    });

    it('validates firstName, lastName and role on update', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeUserDoc());
      await expect(userService.updateUser(VALID_ID, { firstName: 'X' })).rejects.toMatchObject({
        statusCode: 400
      });
      await expect(userService.updateUser(VALID_ID, { lastName: 'Y' })).rejects.toMatchObject({
        statusCode: 400
      });
      await expect(userService.updateUser(VALID_ID, { role: 'hacker' })).rejects.toMatchObject({
        statusCode: 400
      });
    });

    it('updates allowed fields and saves user', async () => {
      const doc = makeUserDoc();
      jest.spyOn(User, 'findById').mockResolvedValue(doc);

      const updated = await userService.updateUser(VALID_ID, {
        firstName: 'Karim',
        lastName: 'Alami',
        role: 'medecin',
        phone: '+212611111111',
        specialite: 'Cardiologie',
        isActive: false
      });

      expect(doc.save).toHaveBeenCalled();
      expect(updated.firstName).toBe('Karim');
      expect(updated.role).toBe('medecin');
      expect(updated.specialite).toBe('Cardiologie');
      expect(updated.isActive).toBe(false);
    });
  });

  describe('userService.updateUserStatus', () => {
    it('rejects invalid id, non-boolean isActive, self-deactivation and missing user', async () => {
      await expect(userService.updateUserStatus('bad', true, OTHER_ID)).rejects.toMatchObject({
        statusCode: 400
      });
      await expect(userService.updateUserStatus(VALID_ID, 'yes', OTHER_ID)).rejects.toMatchObject({
        statusCode: 400
      });
      await expect(userService.updateUserStatus(VALID_ID, false, VALID_ID)).rejects.toMatchObject({
        statusCode: 400
      });
      jest.spyOn(User, 'findById').mockResolvedValue(null);
      await expect(userService.updateUserStatus(VALID_ID, false, OTHER_ID)).rejects.toMatchObject({
        statusCode: 404
      });
    });

    it('toggles user isActive status', async () => {
      const doc = makeUserDoc({ isActive: true });
      jest.spyOn(User, 'findById').mockResolvedValue(doc);
      const res = await userService.updateUserStatus(VALID_ID, false, OTHER_ID);
      expect(doc.save).toHaveBeenCalled();
      expect(res.isActive).toBe(false);
    });
  });

  describe('userService.deleteUser', () => {
    it('rejects invalid id, self-deletion and missing user', async () => {
      await expect(userService.deleteUser('bad', OTHER_ID)).rejects.toMatchObject({
        statusCode: 400
      });
      await expect(userService.deleteUser(VALID_ID, VALID_ID)).rejects.toMatchObject({
        statusCode: 400
      });
      jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(null);
      await expect(userService.deleteUser(VALID_ID, OTHER_ID)).rejects.toMatchObject({
        statusCode: 404
      });
    });

    it('deletes existing user and returns sanitized object', async () => {
      jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(makeUserDoc());
      const res = await userService.deleteUser(VALID_ID, OTHER_ID);
      expect(res.email).toBe('salma@meditrack.ma');
    });
  });

  describe('userController', () => {
    function makeRes() {
      return {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
    }

    it('handles getById, update and remove success & errors', async () => {
      const next = jest.fn();
      const res = makeRes();

      jest.spyOn(userService, 'getUserById').mockResolvedValue({ id: VALID_ID });
      await userController.getById({ params: { id: VALID_ID } }, res, next);
      expect(res.status).toHaveBeenCalledWith(200);

      jest.spyOn(userService, 'updateUser').mockResolvedValue({ id: VALID_ID, firstName: 'Karim' });
      await userController.update({ params: { id: VALID_ID }, body: { firstName: 'Karim' } }, res, next);
      expect(res.status).toHaveBeenCalledWith(200);

      jest.spyOn(userService, 'deleteUser').mockResolvedValue({ id: VALID_ID });
      await userController.remove({ params: { id: VALID_ID }, user: { id: OTHER_ID } }, res, next);
      expect(res.status).toHaveBeenCalledWith(200);

      const err = new Error('boom');
      jest.spyOn(userService, 'deleteUser').mockRejectedValue(err);
      await userController.remove({ params: { id: VALID_ID }, user: { id: OTHER_ID } }, res, next);
      expect(next).toHaveBeenCalledWith(err);
    });
  });
});
