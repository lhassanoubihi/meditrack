const statsService = require('../services/stats.service');

async function getDashboard(req, res, next) {
  try {
    const dashboard = await statsService.getDoctorDashboardStats(req.query, req.user);
    return res.status(200).json({
      status: 'success',
      data: dashboard
    });
  } catch (err) {
    return next(err);
  }
}

async function getSpecialtyStats(req, res, next) {
  try {
    const stats = await statsService.getSpecialtyStats(req.query, req.user);
    return res.status(200).json({
      status: 'success',
      data: stats
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  getSpecialtyStats
};
