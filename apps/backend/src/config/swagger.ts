export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ClientPilot AI Backend API',
    version: '0.1.0',
    description:
      'REST API for ClientPilot AI — worldwide AI-powered client discovery, enrichment, and lead generation.',
  },
  servers: [
    {
      url: 'http://localhost:4000',
      description: 'Local Development Server',
    },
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
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'System & dependency health check',
        security: [],
        responses: { 200: { description: 'Health status payload' } },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register a new workspace user',
        security: [],
        responses: { 201: { description: 'User registered with access & refresh tokens' } },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate user and issue JWT tokens',
        security: [],
        responses: { 200: { description: 'Authenticated session' } },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token and issue new access token',
        security: [],
        responses: { 200: { description: 'Tokens rotated' } },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke current refresh session',
        security: [],
        responses: { 200: { description: 'Logged out' } },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Authentication'],
        summary: 'Get authenticated user profile',
        responses: { 200: { description: 'User profile' } },
      },
      patch: {
        tags: ['Authentication'],
        summary: 'Update user profile or password',
        responses: { 200: { description: 'Profile updated' } },
      },
    },
    '/api/overview': {
      get: {
        tags: ['Dashboard'],
        summary: 'Get live dashboard statistics from PostgreSQL',
        responses: { 200: { description: 'Overview metrics' } },
      },
    },
    '/api/companies': {
      get: {
        tags: ['Companies'],
        summary: 'List companies with pagination, filtering, search, and sorting',
        responses: { 200: { description: 'Paginated companies' } },
      },
      post: {
        tags: ['Companies'],
        summary: 'Create a company',
        responses: { 201: { description: 'Company created' } },
      },
    },
    '/api/leads': {
      get: {
        tags: ['Leads'],
        summary: 'List leads with pagination, filtering, search, and sorting',
        responses: { 200: { description: 'Paginated leads' } },
      },
      post: {
        tags: ['Leads'],
        summary: 'Create a lead with duplicate prevention',
        responses: { 201: { description: 'Lead created' } },
      },
    },
    '/api/contacts': {
      get: {
        tags: ['Contacts'],
        summary: 'List contacts with pagination, filtering, search, and sorting',
        responses: { 200: { description: 'Paginated contacts' } },
      },
      post: {
        tags: ['Contacts'],
        summary: 'Create a business contact',
        responses: { 201: { description: 'Contact created' } },
      },
    },
    '/api/lead-sources': {
      get: {
        tags: ['Lead Sources'],
        summary: 'List configured lead sources',
        responses: { 200: { description: 'Lead sources list' } },
      },
      post: {
        tags: ['Lead Sources'],
        summary: 'Create a lead source (Admin/Super Admin)',
        responses: { 201: { description: 'Lead source created' } },
      },
    },
    '/api/website-audits': {
      get: {
        tags: ['Website Audits'],
        summary: 'List website audits',
        responses: { 200: { description: 'Paginated website audits' } },
      },
      post: {
        tags: ['Website Audits'],
        summary: 'Run a website audit via AI service and store in PostgreSQL',
        responses: { 201: { description: 'Audit recorded' } },
      },
    },
    '/api/jobs': {
      get: {
        tags: ['Discovery Jobs'],
        summary: 'List discovery jobs',
        responses: { 200: { description: 'Discovery jobs list' } },
      },
    },
    '/api/jobs/discovery': {
      post: {
        tags: ['Discovery Jobs'],
        summary: 'Create and enqueue a BullMQ discovery job',
        responses: { 201: { description: 'Discovery job queued' } },
      },
    },
    '/api/discovery/run': {
      post: {
        tags: ['Company Discovery Engine'],
        summary: 'Discover companies worldwide, classify, deduplicate, and save to PostgreSQL',
        responses: { 201: { description: 'Discovery completed' } },
      },
    },
    '/api/discovery/keywords': {
      get: {
        tags: ['Company Discovery Engine'],
        summary: 'List saved search keywords',
        responses: { 200: { description: 'Keywords list' } },
      },
      post: {
        tags: ['Company Discovery Engine'],
        summary: 'Create a search keyword',
        responses: { 201: { description: 'Keyword created' } },
      },
    },
    '/api/email-discovery/discover': {
      post: {
        tags: ['Business Email Discovery'],
        summary: 'Discover publicly available business emails by domain or contact-page analysis',
        responses: { 201: { description: 'Emails discovered and stored' } },
      },
    },
    '/api/phone-discovery/discover': {
      post: {
        tags: ['Business Phone Discovery'],
        summary: 'Discover and format publicly listed business phone numbers',
        responses: { 201: { description: 'Phones discovered and stored' } },
      },
    },
    '/api/freelance/discover': {
      post: {
        tags: ['Freelance Opportunity Engine'],
        summary: 'Discover freelance web development projects via authorized public APIs',
        responses: { 201: { description: 'Opportunities discovered and matched' } },
      },
    },
    '/api/freelance/opportunities': {
      get: {
        tags: ['Freelance Opportunity Engine'],
        summary: 'List deduplicated opportunities sorted by technical skill match score',
        responses: { 200: { description: 'Paginated opportunities' } },
      },
    },
    '/api/search/providers': {
      get: {
        tags: ['Search Integration'],
        summary: 'List supported search providers and web development search categories',
        responses: { 200: { description: 'Providers and categories' } },
      },
    },
    '/api/search/execute': {
      post: {
        tags: ['Search Integration'],
        summary: 'Execute authorized search via provider adapter and store deduplicated results',
        responses: { 201: { description: 'Search executed and results stored' } },
      },
    },
    '/api/search/results': {
      get: {
        tags: ['Search Integration'],
        summary: 'List stored search results with original source URLs',
        responses: { 200: { description: 'Paginated search results' } },
      },
    },
    '/api/search/history': {
      get: {
        tags: ['Search Integration'],
        summary: 'List saved search history for the current user',
        responses: { 200: { description: 'Paginated search history' } },
      },
    },
    '/api/ai/score': {
      post: {
        tags: ['AI Analysis'],
        summary: 'Score a lead via FastAPI AI service and persist LeadScore',
        responses: { 201: { description: 'Lead scored' } },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List user notifications',
        responses: { 200: { description: 'Paginated notifications' } },
      },
    },
    '/api/activity': {
      get: {
        tags: ['Activity History'],
        summary: 'List audit activity logs',
        responses: { 200: { description: 'Paginated activity logs' } },
      },
    },
  },
};
