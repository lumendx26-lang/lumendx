const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const authorizeRoles = require('../middleware/authorizeRoles');
const imageUpload = require('../middleware/imageUpload');
const { CLINICAL_ROLES } = require('../utils/roles');
const { validateObjectId } = require('../controllers/patientController');
const images = require('../controllers/imageController');

router.get('/', asyncHandler(images.listImages));
router.post('/', authorizeRoles(...CLINICAL_ROLES), imageUpload.single('image'), asyncHandler(images.uploadImage));
router.get('/:id', validateObjectId, asyncHandler(images.getImage));
router.get('/:id/file', validateObjectId, asyncHandler(images.getImageFile));
router.delete('/:id', validateObjectId, authorizeRoles(...CLINICAL_ROLES), asyncHandler(images.deleteImage));

module.exports = router;
