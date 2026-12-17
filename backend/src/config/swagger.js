const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'WayneMart Enterprise Quick Commerce API',
      version: '1.0.0',
      description:
        'Production MVC REST API for WayneMart Quick Commerce across Customer, Seller, Delivery Partner, and Admin panels.',
    },
    servers: [
      { url: 'https://waynemart.onrender.com/api/v1', description: 'Production Render API' },
      { url: '/api/v1', description: 'API v1' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: [],
};

const baseSpec = swaggerJsdoc(options);

// Programmatic route documentation summary so Swagger UI is always rich and accurate
baseSpec.paths = {
  '/health': { get: { summary: 'Health & readiness probe', tags: ['System'], responses: { 200: { description: 'OK' } } } },
  '/auth/register': { post: { summary: 'Register customer/seller/delivery user', tags: ['Auth'], responses: { 201: { description: 'Created' } } } },
  '/auth/login': { post: { summary: 'Login with email/phone and password', tags: ['Auth'], responses: { 200: { description: 'Authenticated' } } } },
  '/auth/refresh': { post: { summary: 'Rotate JWT refresh token', tags: ['Auth'], responses: { 200: { description: 'Tokens refreshed' } } } },
  '/quick-commerce/stores/nearby': { get: { summary: 'Find nearby serviceable stores by lat/lng', tags: ['Customer'], responses: { 200: { description: 'Store list' } } } },
  '/quick-commerce/products': { get: { summary: 'Search & filter products across nearby stores', tags: ['Customer'], responses: { 200: { description: 'Product list' } } } },
  '/cart': { get: { summary: 'Get multi-store cart grouped by store with pricing breakdown', tags: ['Cart'], responses: { 200: { description: 'Cart' } } } },
  '/orders/checkout': { post: { summary: 'Checkout cart and split into independent store orders', tags: ['Orders'], responses: { 201: { description: 'Orders created' } } } },
  '/seller/stores/register': { post: { summary: 'Register Quick Commerce seller store', tags: ['Seller'], responses: { 201: { description: 'Pending approval' } } } },
  '/seller/orders/{id}/status': { patch: { summary: 'Update seller order workflow & trigger auto-dispatch', tags: ['Seller'], responses: { 200: { description: 'Updated' } } } },
  '/delivery/heartbeat': { post: { summary: 'Update delivery partner GPS & online availability', tags: ['Delivery'], responses: { 200: { description: 'Updated' } } } },
  '/delivery/assignments/{id}/respond': { post: { summary: 'Accept or reject dispatch assignment', tags: ['Delivery'], responses: { 200: { description: 'Updated' } } } },
  '/admin/overview': { get: { summary: 'Admin GMV, revenue, dispatch, and SLA overview', tags: ['Admin'], responses: { 200: { description: 'Overview metrics' } } } },
  '/payments/webhook/razorpay': { post: { summary: 'Verify Razorpay HMAC webhook', tags: ['Payments'], responses: { 200: { description: 'Processed' } } } },
};

module.exports = baseSpec;
