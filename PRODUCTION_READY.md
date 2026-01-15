# Production Deployment Checklist & Configuration

## Pre-Production Setup

### 1. Environment Variables (.env)
Before deploying to production, update your `.env` file:

```env
# PRODUCTION SETTINGS
NODE_ENV=production
PORT=3000
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# STRIPE PRODUCTION KEYS (replace pk_test_ with pk_live_)
STRIPE_PUBLISHABLE_KEY=pk_live_YOUR_PRODUCTION_KEY
STRIPE_SECRET_KEY=sk_live_YOUR_PRODUCTION_KEY
STRIPE_WEBHOOK_SECRET=whsec_YOUR_PRODUCTION_SECRET
STRIPE_ACCOUNT_ID=acct_YOUR_ACCOUNT_ID

# SECURITY KEYS (generate new strong random strings)
SESSION_SECRET=generate_a_long_random_string_here_minimum_32_characters
ENCRYPTION_KEY=generate_another_long_random_string_here_32_characters

# LOGGING
LOG_LEVEL=error
```

### 2. Generate Secure Keys
```bash
# Generate SESSION_SECRET (Node.js)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. SSL/HTTPS Configuration
- Obtain SSL certificate from Let's Encrypt or other provider
- Update Stripe webhook URL to use HTTPS
- Force HTTPS redirect in production

### 4. Stripe Production Setup
1. Switch from test mode to live mode
2. Update all keys to pk_live_ and sk_live_
3. Configure webhook for production URL
4. Set up proper error handling and notifications
5. Enable 3D Secure for increased security

### 5. Server Deployment Providers

#### Option A: Heroku
```bash
# Install Heroku CLI
# Create Procfile
echo "web: npm start" > Procfile

# Deploy
heroku create your-app-name
git push heroku main
heroku config:set NODE_ENV=production
heroku config:set STRIPE_SECRET_KEY=sk_live_...
```

#### Option B: AWS (EC2)
```bash
# On EC2 instance
sudo apt update
sudo apt install nodejs npm
git clone your-repo
cd your-repo
npm install
npm start
```

#### Option C: Google Cloud Run
```bash
# Create Dockerfile
docker build -t payment-system .
docker push gcr.io/your-project/payment-system
gcloud run deploy payment-system --image gcr.io/your-project/payment-system
```

#### Option D: DigitalOcean App Platform
- Connect GitHub repo
- Set environment variables
- Auto-deploy on push

### 6. Database Integration

Add payment logging to your database:

```javascript
// Add to server.js
const recordTransaction = async (paymentIntent) => {
    const transaction = {
        id: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
        created_at: new Date(),
        metadata: paymentIntent.metadata
    };
    
    // Save to your database
    // await database.transactions.create(transaction);
};
```

### 7. Email Notifications

Add email service (SendGrid, AWS SES, or Mailgun):

```javascript
// Add to webhook handler
if (event.type === 'payment_intent.succeeded') {
    const paymentIntent = event.data.object;
    
    // Send confirmation email
    await sendEmail({
        to: paymentIntent.metadata.customer_email,
        subject: 'Payment Confirmation',
        body: `Your payment of ${paymentIntent.amount / 100} ${paymentIntent.currency.toUpperCase()} was successful.`
    });
}
```

### 8. Monitoring & Alerts

Implement monitoring with:
- **Error Tracking**: Sentry.io
- **Application Monitoring**: DataDog, New Relic
- **Log Aggregation**: CloudWatch, ELK Stack
- **Uptime Monitoring**: UptimeRobot, Pingdom

### 9. Load Balancing (If needed)

```javascript
// Add health check for load balancer
app.get('/health', (req, res) => {
    res.status(200).json({ 
        status: 'healthy',
        timestamp: new Date().toISOString()
    });
});
```

### 10. Rate Limiting

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', limiter);
```

### 11. Security Headers

```javascript
// Install: npm install helmet
const helmet = require('helmet');
app.use(helmet());
```

### 12. Input Validation

```javascript
const { body, validationResult } = require('express-validator');

app.post('/api/create-payment-intent',
    body('amount').isInt({ min: 50, max: 99999999 }),
    body('currency').isIn(['usd', 'eur', 'gbp', 'aud', 'cad']),
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        // Process payment
    }
);
```

---

## Docker Deployment

### Dockerfile
```dockerfile
FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
```

### Docker Compose (with database)
```yaml
version: '3.8'

services:
  payment-server:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY}
      - STRIPE_PUBLISHABLE_KEY=${STRIPE_PUBLISHABLE_KEY}
    depends_on:
      - postgres
    
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: payments
      POSTGRES_PASSWORD: secure_password
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

---

## Performance Optimization

### 1. Enable Compression
```javascript
const compression = require('compression');
app.use(compression());
```

### 2. Database Connection Pooling
```javascript
const pool = new Pool({
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});
```

### 3. Caching Strategy
```javascript
app.get('/api/config', (req, res) => {
    res.set('Cache-Control', 'public, max-age=3600');
    res.json({ publishableKey: process.env.STRIPE_PUBLISHABLE_KEY });
});
```

### 4. CDN for Static Files
- Use CloudFront (AWS), Cloudflare, or Bunny CDN
- Serve Stripe.js from CDN
- Cache images and CSS

---

## Backup & Recovery

### Database Backups
```bash
# PostgreSQL daily backup
0 2 * * * pg_dump production_db > /backups/db_$(date +\%Y\%m\%d).sql
```

### Disaster Recovery Plan
1. Regular database backups (daily)
2. Test recovery procedure monthly
3. Keep encryption keys in secure location
4. Document recovery steps

---

## Compliance & Security

### PCI DSS Requirements
- ✅ Use Stripe for PCI compliance (handled by Stripe)
- ✅ Never store raw card data
- ✅ Use HTTPS for all communications
- ✅ Keep server software updated
- ✅ Maintain audit logs

### GDPR Compliance
- ✅ Get user consent before processing
- ✅ Allow users to request data deletion
- ✅ Implement data retention policies
- ✅ Document data processing activities

### Payment Security Standards
- ✅ Enable 3D Secure
- ✅ Implement fraud detection
- ✅ Use API keys for authentication
- ✅ Monitor suspicious activities

---

## Post-Deployment Checklist

- [ ] All environment variables set correctly
- [ ] SSL/HTTPS enabled
- [ ] Stripe webhook configured
- [ ] Database backups enabled
- [ ] Monitoring and alerts configured
- [ ] Error tracking enabled
- [ ] Email notifications working
- [ ] Database logging implemented
- [ ] Rate limiting enabled
- [ ] Security headers configured
- [ ] Load balancing configured (if needed)
- [ ] CDN enabled for static files
- [ ] Regular security audits scheduled
- [ ] Team trained on incident response
- [ ] Documentation updated

---

## Monitoring & Maintenance

### Weekly Tasks
- [ ] Check error logs
- [ ] Review failed payments
- [ ] Monitor server performance
- [ ] Check disk space

### Monthly Tasks
- [ ] Security updates
- [ ] Database optimization
- [ ] Backup verification
- [ ] Performance analysis

### Quarterly Tasks
- [ ] Security audit
- [ ] Load testing
- [ ] Disaster recovery drill
- [ ] Update dependencies

---

## Support & Incident Response

### Emergency Contacts
- Stripe Support: https://support.stripe.com
- Your hosting provider support
- Database provider support

### Common Issues & Fixes
1. **Payment Intent Creation Fails**: Check API keys and account configuration
2. **Webhook Not Received**: Verify webhook URL and Stripe account
3. **Server Timeout**: Check database connections and API response times
4. **High Error Rate**: Review logs and enable monitoring

---

**Remember**: Always test thoroughly in test mode before going live with production keys!
