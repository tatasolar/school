-- Rename BrandMart to Agent Support across existing data

-- Update widget config defaults
UPDATE widget_configs
SET business_name = 'Agent Support',
    welcome_message = 'Hi! Welcome to Agent Support. How can we help you today?',
    upi_payment_link = 'upi://pay?pa=popat@upi&pn=PopatAI&am=1&cu=INR'
WHERE business_name LIKE '%BrandMart%';

-- Update quick responses
UPDATE quick_responses SET content = 'Hello! Welcome to Agent Support. How can I help you today?' WHERE title = 'Greeting' AND content LIKE '%BrandMart%';
UPDATE quick_responses SET content = 'Thank you for contacting Agent Support! Is there anything else I can help you with?' WHERE title = 'Thank You' AND content LIKE '%BrandMart%';
