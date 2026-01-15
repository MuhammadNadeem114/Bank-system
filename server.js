const express = require('express');
const Stripe = require('stripe');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Stripe with secret key
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

// Middleware
app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost:5500',
    credentials: true
}));
app.use(express.json());
app.use(express.static(__dirname));
app.use(express.static('public'));

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Config endpoint - expose publishable key to frontend
app.get('/api/config', (req, res) => {
    res.json({
        publishableKey: process.env.STRIPE_PUBLISHABLE_KEY
    });
});

// Create Payment Intent
app.post('/api/create-payment-intent', async (req, res) => {
    try {
        const { amount, currency = 'usd', description } = req.body;
        
        // Validate input
        if (!amount || amount < 50) { // Minimum $0.50
            return res.status(400).json({ 
                error: 'Invalid amount. Minimum payment is $0.50' 
            });
        }
        
        if (!['usd', 'eur', 'gbp', 'aud', 'cad'].includes(currency.toLowerCase())) {
            return res.status(400).json({ 
                error: 'Unsupported currency' 
            });
        }
        
        // Create Payment Intent
        const paymentIntentData = {
            amount: Math.round(amount),
            currency: currency.toLowerCase(),
            description: description || 'Payment from FinTechPay',
            automatic_payment_methods: {
                enabled: true,
                allow_redirects: 'always'
            }
        };

        // Only add transfer_data if account ID is configured
        if (process.env.STRIPE_ACCOUNT_ID && process.env.STRIPE_ACCOUNT_ID !== 'acct_YOUR_ACCOUNT_ID_HERE') {
            paymentIntentData.transfer_data = {
                destination: process.env.STRIPE_ACCOUNT_ID
            };
        }

        const paymentIntent = await stripe.paymentIntents.create(paymentIntentData);
        
        // Return client secret (NEVER return full PaymentIntent object)
        res.json({
            client_secret: paymentIntent.client_secret,
            id: paymentIntent.id
        });
        
    } catch (error) {
        console.error('Error creating payment intent:', error);
        res.status(500).json({ 
            error: 'Failed to create payment intent',
            message: error.message 
        });
    }
});

// Webhook endpoint for Stripe events
app.post('/api/webhook', express.raw({type: 'application/json'}), (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;
    
    try {
        // Verify webhook signature
        event = stripe.webhooks.constructEvent(
            req.body,
            sig,
            process.env.STRIPE_WEBHOOK_SECRET
        );
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    
    // Handle specific events
    switch (event.type) {
        case 'payment_intent.succeeded':
            const paymentIntent = event.data.object;
            console.log(`Payment succeeded: ${paymentIntent.id}`);
            // Update your database, send confirmation email, etc.
            break;
            
        case 'payment_intent.payment_failed':
            const failedPayment = event.data.object;
            console.log(`Payment failed: ${failedPayment.id}`);
            break;
            
        case 'charge.succeeded':
            const charge = event.data.object;
            console.log(`Charge succeeded: ${charge.id}`);
            break;
            
        default:
            console.log(`Unhandled event type: ${event.type}`);
    }
    
    res.json({ received: true });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ 
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Payment server running on port ${PORT}`);
    console.log(`✅ Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`✅ CORS enabled for: ${process.env.ALLOWED_ORIGINS || 'http://localhost:5500'}`);
});