const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const authorizeRoles = require('../middleware/authorizeRoles');
const { CLINICAL_ROLES } = require('../utils/roles');
const patients = require('../controllers/patientController');

router.get('/', asyncHandler(patients.listPatients));
router.post('/', authorizeRoles(...CLINICAL_ROLES), asyncHandler(patients.createPatient));
router.get('/:id', patients.validateObjectId, asyncHandler(patients.getPatient));
router.put('/:id', patients.validateObjectId, authorizeRoles(...CLINICAL_ROLES), asyncHandler(patients.updatePatient));
router.get('/:id/timeline', patients.validateObjectId, asyncHandler(patients.getTimeline));

module.exports = router;
