class PaymentProcessor {
    constructor() {
        // Initialize stripe as null - will be set after fetching config
        this.stripe = null;
        
        // Initialize on DOM load
        document.addEventListener('DOMContentLoaded', () => {
            this.init();
        });
    }

    async init() {
        try {
            // Get Stripe publishable key from server
            const config = await this.getStripeConfig();
            
            // Initialize Stripe with the key
            this.stripe = Stripe(config.publishableKey);
            
            // Now initialize everything else
            this.initializeElements();
            this.setupEventListeners();
            this.updateCurrencyDisplay();
            
            console.log('✅ Payment processor initialized');
            
        } catch (error) {
            console.error('❌ Failed to initialize:', error);
            this.showError('Payment system is unavailable. Please refresh the page.');
        }
    }

    async getStripeConfig() {
        try {
            const response = await fetch('/api/config');
            if (!response.ok) {
                throw new Error('Failed to fetch Stripe config');
            }
            const config = await response.json();
            
            if (!config.publishableKey || config.publishableKey.includes('YOUR_PUBLISHABLE_KEY')) {
                throw new Error('Stripe publishable key not configured. Please update your .env file with your Stripe API keys.');
            }
            
            return config;
        } catch (error) {
            console.error('Error fetching Stripe config:', error);
            throw new Error('Unable to load payment configuration. Please refresh the page.');
        }
    }

    initializeElements() {
        // Initialize DOM elements
        this.amountInput = document.getElementById('amount');
        this.currencySelect = document.getElementById('currency');
        this.currencyDisplay = document.getElementById('currency-display');
        this.payButton = document.getElementById('pay-button');
        this.buttonAmount = document.getElementById('button-amount');
        this.processingState = document.getElementById('processing-state');
        this.resultArea = document.getElementById('result-area');
        this.successCard = document.getElementById('success-card');
        this.errorCard = document.getElementById('error-card');
        this.transactionId = document.getElementById('transaction-id');
        this.transactionAmount = document.getElementById('transaction-amount');
        this.errorMessage = document.getElementById('error-message');
        this.cardErrors = document.getElementById('card-errors');
        
        // Initialize Stripe Elements
        this.setupStripeElements();
    }

    async setupStripeElements() {
        if (!this.stripe) return;
        
        // Create Stripe Elements instance
        this.elements = this.stripe.elements();
        
        // Create card element
        const style = {
            base: {
                color: '#1f2937',
                fontFamily: '"Inter", sans-serif',
                fontSize: '16px',
                '::placeholder': {
                    color: '#6b7280'
                }
            }
        };

        this.cardElement = this.elements.create('card', { 
            style, 
            hidePostalCode: true 
        });
        
        this.cardElement.mount('#card-element');
        
        // Handle card validation
        this.cardElement.on('change', (event) => {
            this.handleCardValidation(event);
        });
    }

    setupEventListeners() {
        // Amount input
        this.amountInput.addEventListener('input', (e) => {
            this.formatAmountInput(e);
            this.updatePayButton();
        });

        // Currency change
        this.currencySelect.addEventListener('change', () => {
            this.updateCurrencyDisplay();
            this.updatePayButton();
        });

        // Payment method buttons
        document.querySelectorAll('.payment-method').forEach(button => {
            button.addEventListener('click', (e) => {
                this.selectPaymentMethod(e.target.closest('.payment-method'));
            });
        });

        // Pay button
        this.payButton.addEventListener('click', () => this.handlePayment());

        // New payment button
        document.getElementById('new-payment').addEventListener('click', () => {
            this.resetPaymentForm();
        });

        // Retry button
        document.getElementById('retry-payment').addEventListener('click', () => {
            this.resetPaymentForm();
        });
    }

    formatAmountInput(e) {
        let value = e.target.value;
        
        // Remove non-numeric characters except decimal point
        value = value.replace(/[^\d.]/g, '');
        
        // Ensure only one decimal point
        const parts = value.split('.');
        if (parts.length > 2) {
            value = parts[0] + '.' + parts.slice(1).join('');
        }
        
        // Limit to 2 decimal places
        if (parts.length === 2 && parts[1].length > 2) {
            value = parts[0] + '.' + parts[1].substring(0, 2);
        }
        
        e.target.value = value;
        this.updatePayButton();
    }

    updateCurrencyDisplay() {
        const currency = this.currencySelect.value;
        const symbols = {
            usd: '$',
            eur: '€',
            gbp: '£',
            aud: 'A$',
            cad: 'C$'
        };
        this.currencyDisplay.textContent = symbols[currency] || '$';
        this.updateAmountDisplay();
    }

    updateAmountDisplay() {
        const amount = parseFloat(this.amountInput.value) || 0;
        this.buttonAmount.textContent = `${this.currencyDisplay.textContent}${amount.toFixed(2)}`;
    }

    updatePayButton() {
        const amount = parseFloat(this.amountInput.value) || 0;
        const minAmount = 0.50;
        
        this.payButton.disabled = !(amount >= minAmount);
        this.updateAmountDisplay();
    }

    selectPaymentMethod(button) {
        // Update active state
        document.querySelectorAll('.payment-method').forEach(btn => {
            btn.classList.remove('active');
        });
        button.classList.add('active');
    }

    handleCardValidation(event) {
        if (event.error) {
            this.cardErrors.textContent = event.error.message;
            this.cardErrors.style.display = 'block';
        } else {
            this.cardErrors.textContent = '';
            this.cardErrors.style.display = 'none';
        }
    }

    async handlePayment() {
        const amount = parseFloat(this.amountInput.value);
        const currency = this.currencySelect.value;
        const minAmount = 0.50;
        
        // Validate amount
        if (isNaN(amount) || amount < minAmount) {
            this.showError(`Please enter a valid amount (minimum $${minAmount})`);
            return;
        }
        
        // Convert to cents
        const amountInCents = Math.round(amount * 100);
        
        // Show processing
        this.showProcessing();
        
        try {
            // 1. Create payment intent
            const paymentIntent = await this.createPaymentIntent(amountInCents, currency);
            
            // 2. Confirm payment
            const result = await this.stripe.confirmCardPayment(
                paymentIntent.client_secret,
                {
                    payment_method: {
                        card: this.cardElement
                    }
                }
            );
            
            // 3. Handle result
            if (result.error) {
                throw new Error(result.error.message);
            } else if (result.paymentIntent.status === 'succeeded') {
                this.showSuccess(result.paymentIntent);
            } else {
                throw new Error('Payment processing failed');
            }
        } catch (error) {
            console.error('Payment error:', error);
            this.showError(error.message || 'Payment failed. Please try again.');
        }
    }

    async createPaymentIntent(amount, currency) {
        const response = await fetch('/api/create-payment-intent', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                amount: amount,
                currency: currency
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to create payment');
        }
        
        return await response.json();
    }

    showProcessing() {
        this.payButton.disabled = true;
        this.processingState.classList.add('active');
        this.resultArea.classList.add('hidden');
    }

    showSuccess(paymentIntent) {
        this.processingState.classList.remove('active');
        this.resultArea.classList.remove('hidden');
        this.successCard.classList.remove('hidden');
        this.errorCard.classList.add('hidden');
        
        // Display transaction details
        this.transactionId.textContent = paymentIntent.id.substring(0, 8) + '...';
        this.transactionAmount.textContent = 
            `${(paymentIntent.amount / 100).toFixed(2)} ${paymentIntent.currency.toUpperCase()}`;
        
        // Hide payment form
        document.querySelector('.payment-card').classList.add('hidden');
    }

    showError(message) {
        this.processingState.classList.remove('active');
        this.resultArea.classList.remove('hidden');
        this.successCard.classList.add('hidden');
        this.errorCard.classList.remove('hidden');
        this.errorMessage.textContent = message;
        this.payButton.disabled = false;
    }

    resetPaymentForm() {
        // Reset form
        this.amountInput.value = '';
        this.currencySelect.value = 'usd';
        if (this.cardElement) {
            this.cardElement.clear();
        }
        
        // Reset UI
        this.resultArea.classList.add('hidden');
        document.querySelector('.payment-card').classList.remove('hidden');
        this.processingState.classList.remove('active');
        this.cardErrors.textContent = '';
        this.cardErrors.style.display = 'none';
        
        // Reset payment method
        const cardButton = document.querySelector('.payment-method[data-method="card"]');
        if (cardButton) {
            this.selectPaymentMethod(cardButton);
        }
        
        // Update displays
        this.updateCurrencyDisplay();
        this.updatePayButton();
        
        // Focus on amount
        this.amountInput.focus();
    }
}

// Initialize the payment processor
const paymentProcessor = new PaymentProcessor();