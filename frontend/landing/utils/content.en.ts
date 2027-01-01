import ID_CONTENT from './content.id'

type ContentRecord = Record<string, unknown>

type DeepWidenPartial<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends readonly (infer U)[]
        ? readonly DeepWidenPartial<U>[]
        : T extends Record<string, unknown>
          ? { [K in keyof T]?: DeepWidenPartial<T[K]> }
          : T

const mergeLocaleContent = <T extends ContentRecord>(base: T, overrides: DeepWidenPartial<T>): T => {
  if (Array.isArray(base)) {
    return (Array.isArray(overrides) ? overrides : base) as T
  }

  const merged: ContentRecord = { ...base }

  for (const key of Object.keys(overrides)) {
    const baseValue = base[key]
    const overrideValue = overrides[key]

    if (overrideValue === undefined) {
      continue
    }

    if (
      baseValue &&
      overrideValue &&
      typeof baseValue === 'object' &&
      typeof overrideValue === 'object' &&
      !Array.isArray(baseValue) &&
      !Array.isArray(overrideValue)
    ) {
      merged[key] = mergeLocaleContent(baseValue as ContentRecord, overrideValue as ContentRecord)
      continue
    }

    merged[key] = overrideValue
  }

  return merged as T
}

const EN_CONTENT = mergeLocaleContent(ID_CONTENT, {
  nav: {
    home: 'Home',
    products: 'Products',
    services: 'Services',
    partnerships: 'Engagement Models',
    about: 'About Us',
    contact: 'Contact',
    pricing: 'Pricing',
    articles: 'Articles',
  },
  common: {
    loading: 'Loading...',
    error: 'Something went wrong',
    success: 'Success',
    cancel: 'Cancel',
    save: 'Save',
    close: 'Close',
    back: 'Back',
    next: 'Next',
    submit: 'Submit',
    learnMore: 'Learn more',
    search: 'Search',
    all: 'All',
    yes: 'Yes',
    no: 'No',
    or: 'or',
    contact: 'Contact',
    email: 'Email',
    phone: 'Phone',
    whatsapp: 'WhatsApp',
    download: 'Download',
    noResults: 'No results found.',
  },
  home: {
    title: 'CoreAsia - Web Development & Custom Web App Agency Indonesia',
    description:
      'CoreAsia is an Indonesian digital agency offering professional web development, custom web applications, website monitoring dashboards, and enterprise digital solutions.',
    hero: {
      // v1: 'Move faster with the CoreAsia product ecosystem.'
      // v1: 'From certification operations to web monitoring and multi-workspace CRM, CoreAsia helps you choose the right product and engagement model for launch, scale, and monetization.'
      title: 'Website development and <span class="ca-gradient-text">custom web applications for business</span>.',
      subtitle:
        'From company websites to operational applications, we help plan, build, and maintain software around the way your team works.',
      ctaPrimary: 'Discuss Your Needs',
      powerStatement:
        'One ecosystem, many solutions — from certification to monitoring to CRM, CoreAsia helps you launch faster and scale smarter.',
      chips: ['Company Websites', 'Custom Web Applications', 'System Integration'],
      animationLabel:
        'Illustration: a training provider is overwhelmed by registrations over chat. CoreAsia builds online registration, and participants now sign up on their own. Have a similar problem? Discuss your needs with us.',
    },
    products: {
      kicker: 'Our Products',
      title: 'Choose the product that fits your team',
      subtitle:
        'Each product solves a focused operational problem while still fitting into a broader ecosystem built for business growth.',
      roadmapKicker: 'Product Roadmap',
      roadmapTitle: 'The next products we are preparing',
      roadmapSubtitle:
        'LMS remains visible as part of the CoreAsia ecosystem direction, so potential clients can understand what solutions are coming next.',
      items: [
        {
          name: 'Pantau by CoreAsia',
          badge: 'Live',
          icon: 'lucide:bar-chart-3',
          tagline: 'Web Monitoring',
          heroDesc: 'GA4 + Search Console + leads + PDF reports in one easy-to-read dashboard.',
          description:
            'An analytics dashboard that brings GA4, Google Search Console, leads, automated PDF reports, and AI assistant together for freelancers, agencies, and businesses.',
          features: [
            'GA4 & GSC in a single dashboard',
            'Automated PDF reports & scheduling',
            'Leads management & webhook',
            'AI assistant for performance analysis',
          ],
          ctaLabel: 'Explore Pantau',
          to: '/products/pantau',
        },
        {
          name: 'Build by CoreAsia',
          badge: 'Service',
          icon: 'lucide:code-2',
          tagline: 'Web & App',
          heroDesc: 'Websites, web apps, or custom systems — from concept to launch, we deliver.',
          description:
            'Build websites, web apps, or custom systems tailored to your business needs. From landing pages to SaaS platforms, we deliver from concept to launch.',
          features: [
            'Professional websites & landing pages',
            'Custom web applications & dashboards',
            'Third-party API & system integration',
          ],
          ctaLabel: 'View Services',
          to: '/products/build',
        },
        {
          name: 'LeadKu by CoreAsia',
          badge: 'Live',
          icon: 'lucide:trending-up',
          tagline: 'Sales CRM',
          heroDesc: 'Leads, pipeline, follow-ups, quotations, and sales reporting in one workspace.',
          description:
            'A CRM for Indonesian sales teams. Bring lead data, activities, quotations, invoices, and manager reporting together so the path to closing stays visible and no follow-up slips through.',
          features: [
            'Visual pipeline & sales funnel',
            'Activities, follow-ups, and reminders',
            'Quotations & invoices linked to deals',
            'Dashboard, forecast, and role-based access',
          ],
          ctaLabel: 'Explore LeadKu',
          to: '/products/leadku',
        },
      ],
      comingSoon: [
        {
          name: 'CoreAsia LMS',
          badge: 'Coming Soon',
          tagline: 'Certification & Training',
          description:
            'A certification and training management platform for teams that need clean workflows, audit-ready operations, and scalable delivery.',
          ctaLabel: 'View LMS Roadmap',
          to: '/products/lms',
        },
      ],
    },
    engagementModels: {
      kicker: 'Engagement Models',
      title: 'Choose the working model that matches your business stage',
      subtitle:
        'We do not force every client into the same commercial model. The structure should match your readiness, execution needs, and growth target.',
      items: [
        {
          name: 'SaaS Subscription',
          description:
            'Use CoreAsia products as subscription software so your team can launch faster without building from scratch.',
          features: [
            'Faster go-live',
            'More controlled upfront cost',
            'Iterative product maintenance',
          ],
          ctaLabel: 'View Pricing',
          to: '/pricing',
        },
        {
          name: 'Venture Partnership',
          description:
            'A revenue-aligned collaboration model for businesses that have market access but want to reduce the burden of upfront tech investment.',
          features: [
            'Growth-aligned incentives',
            'Strategy and delivery move together',
            'Focus on traction and monetization',
          ],
          ctaLabel: 'View Venture Model',
          to: '/solutions/venture',
        },
        {
          name: 'Enterprise Custom',
          description:
            'A tailored approach for organizations that need integration, workflow design, compliance, or more complex delivery structures.',
          features: [
            'Operational scoping based on your needs',
            'Flexible workflows and integrations',
            'Fit for enterprise and regulated use cases',
          ],
          ctaLabel: 'Discuss Enterprise',
          to: '/contact?subject=enterprise',
        },
      ],
    },
    services: {
      kicker: 'Our Services',
      title: 'Need a website or web application?',
      subtitle: 'Beyond digital products, we also provide professional web development services for various business needs.',
      items: [
        { label: 'Website Development', description: 'Company profile, online store, and landing pages, built to order and SEO-ready.', to: '/layanan/jasa-pembuatan-website' },
        { label: 'Web App Development', description: 'Dashboards, portals, and management systems that match your business process.', to: '/layanan/jasa-pembuatan-aplikasi-web' },
        { label: 'Web Monitoring Dashboard', description: 'Monitor website performance from one easy-to-understand dashboard.', to: '/layanan/web-monitoring-dashboard' },
        { label: 'Safety Reporting System', description: 'Incident recaps, committee minutes, and inspection evidence ready to become the periodic report.', to: '/layanan/sistem-pelaporan-k3' },
        { label: 'Clinic Information System', description: 'Integration, medical record migration, and extra modules for healthcare facilities.', to: '/layanan/sistem-informasi-klinik' },
        { label: 'Transaction Management System', description: 'Orders, invoicing, and stock whose records finally match each other.', to: '/layanan/sistem-manajemen-transaksi' },
      ],
    },
    readyCTA: {
      title: 'Ready to choose the right product or engagement model?',
      subtitle:
        'Tell us where your business is heading. We will help map the most realistic path for implementation, launch, and the next stage of growth.',
      ctaPrimary: 'Book a Consultation',
      ctaSecondary: 'Chat via WhatsApp',
    },
  },
  productsPage: {
    title: 'CoreAsia Products & Services',
    description:
      'Explore CoreAsia products and services for website monitoring, custom web/app development, and digital solutions built to scale.',
    hero: {
      kicker: 'Products & Services',
      title: 'Find the <span class="ca-gradient-text">products and services</span> that best fit your digital needs.',
      subtitle:
        'From website performance monitoring to custom web and app development, CoreAsia helps your business operate faster and smarter.',
      ctaPrimary: 'Discuss Your Needs',
      ctaSecondary: 'View Pricing',
      chips: ['Website Analytics', 'Digital Build', 'Custom Solutions'],
    },
    macApps: [
      {
        name: 'CoreAsia Download Manager',
        badge: 'Live',
        icon: 'lucide:download',
        tagline: 'macOS, Windows & Android Download Manager',
        description:
          'A fast download manager for macOS (Apple Silicon), Windows 10/11, and Android 8.0+ (Google Play & Direct APK): save media & files from the web in one click. Multi-connection speed, quality picker, MP3 audio extraction, local queue, and browser extensions. Separate Desktop (1 Mac + 1 Windows) and Android (1 device) licenses.',
        features: [
          'Separate Desktop (1 Mac + 1 Windows) & Android (1 device) licenses',
          'Available on macOS, Windows 10/11 & Android 8.0+ (Google Play & Direct APK)',
          'Quality picker, MP3 audio extraction & multi-connection speed',
          'Persistent queue + local download history',
        ],
        ctaLabel: 'Explore Download Manager',
        to: '/products/downloader',
      },
      {
        name: 'CoreAsia Mounter',
        badge: 'Live',
        icon: 'lucide:hard-drive',
        tagline: 'NTFS for Mac',
        description:
          'Write to NTFS drives on Apple Silicon Macs. Plug in a drive — it is detected and mounted automatically, ready to write from the menu bar. Reading NTFS is free forever.',
        features: [
          'Write to NTFS drives right from the menu bar',
          'Auto-mount every time you plug in',
          'Your Mac stays protected, your data stays put',
          'One-time $25 payment, lifetime — no subscription',
        ],
        ctaLabel: 'Explore Mounter',
        to: '/products/mounter',
      },
      {
        name: 'CoreAsia Beres',
        badge: 'Live',
        icon: 'lucide:file-check-2',
        tagline: 'File & Contact Tools',
        description:
          'Four tools for tidying up files and phone numbers. Photo and PDF compression is free with no account, plus BerkasKilat for complete CPNS, SNBT, and SPMB application files.',
        features: [
          'Photo and PDF compression, free with no limits',
          'BerkasKilat: official size presets per institution',
          'RapiKontak: WhatsApp numbers normalised to the 62 format',
          'One QRIS payment, no account and no subscription',
        ],
        ctaLabel: 'Explore Beres',
        to: '/products/beres',
      },
    ],
    highlights: {
      title: 'A faster way to choose the right product',
      items: [
        {
          title: 'Start from the main bottleneck',
          description:
            'If your bottleneck sits in certification, website visibility, or sales pipeline execution, begin with the product that directly addresses it.',
          icon: 'lucide:target',
        },
        {
          title: 'Launch lean, scale in stages',
          description:
            'The products are designed so you can start with the most urgent operational need without overbuilding too early.',
          icon: 'lucide:rocket',
        },
        {
          title: 'Keep the next integration path open',
          description:
            'As the business grows, CoreAsia can extend into enterprise delivery or a broader partnership model when needed.',
          icon: 'lucide:git-branch-plus',
        },
      ],
    },
    cta: {
      title: 'Still comparing which option is the most realistic?',
      subtitle:
        'Share your workflow, revenue target, or team context and we will help point you to the product with the strongest fit.',
      ctaPrimary: 'Contact CoreAsia',
      ctaSecondary: 'WhatsApp',
    },
  },
  partnershipsPage: {
    title: 'CoreAsia Engagement Models - SaaS, Venture, and Enterprise',
    description:
      'Understand CoreAsia engagement models for SaaS subscription, venture partnership, and enterprise delivery based on business stage and operational complexity.',
    hero: {
      kicker: 'Engagement Models',
      title: 'Choose the <span class="ca-gradient-text">engagement model</span> that fits your business stage realistically.',
      subtitle:
        'CoreAsia does not force every client into the same delivery structure. Each model balances launch speed, upfront investment, and room to grow.',
      ctaPrimary: 'Strategic Consultation',
      ctaSecondary: 'View Products',
      chips: ['Subscription SaaS', 'Venture Partnership', 'Enterprise Delivery'],
    },
    principles: {
      title: 'A simple framework to choose the right model',
      items: [
        {
          title: 'Launch speed',
          description:
            'If you want to go live quickly with lower delivery risk, the SaaS model is usually the most efficient starting point.',
          icon: 'lucide:gauge',
        },
        {
          title: 'Monetization readiness',
          description:
            'If the business has market access but wants to reduce early technology burden, venture partnership may be more relevant.',
          icon: 'lucide:hand-coins',
        },
        {
          title: 'Operational complexity',
          description:
            'If your needs involve integration, custom workflow design, or compliance, enterprise delivery is often the better fit.',
          icon: 'lucide:building-2',
        },
      ],
    },
    cta: {
      title: 'Need help choosing the right delivery model?',
      subtitle:
        'We can help map whether your current need is better served by SaaS subscription, venture, or enterprise execution.',
      ctaPrimary: 'Discuss Engagement Options',
      ctaSecondary: 'WhatsApp',
    },
  },
  about: {
    title: 'About CoreAsia Teknologi - Digital Agency Jakarta, Indonesia',
    description:
      'CoreAsia Teknologi is a software house and digital agency based in Jakarta, Indonesia, building digital products, web monitoring tools, and enterprise solutions.',
    hero: {
      title: 'Building <span class="ca-gradient-text">digital infrastructure for the future</span>',
      subtitle:
        'CoreAsia is in its early stage of building a product ecosystem focused on digital certification, website monitoring, CRM, and realistic delivery models for growth.',
      ctaPrimary: 'Contact Us',
      ctaSecondary: 'WhatsApp',
    },
    schema: {
      name: 'About CoreAsia',
      description: 'Company profile and vision of CoreAsia Teknologi.',
    },
    whyUs: {
      title: 'Why CoreAsia',
      subtitle: 'Technology designed for business growth',
      values: [
        {
          title: 'High Performance',
          description: 'Solutions optimized for speed, clarity, and sustainable scalability.',
          icon: 'lucide:zap',
        },
        {
          title: 'Data Integrity',
          description: 'Security, traceability, and data quality remain part of the delivery baseline.',
          icon: 'lucide:shield-check',
        },
        {
          title: 'Future Proof',
          description: 'Technology decisions are prepared so products can evolve with the client business.',
          icon: 'lucide:bar-chart-3',
        },
      ],
    },
    journey: {
      title: 'What We Are Building Now',
      subtitle: 'Not an inflated company history, but a roadmap we are intentionally building step by step.',
      events: [
        {
          year: 'Start',
          title: 'Founding Stage',
          description: 'CoreAsia is starting by building a clear brand foundation, delivery rhythm, and sharper product positioning.',
          icon: 'lucide:sprout',
        },
        {
          year: 'Focus',
          title: 'Flagship Product Validation',
          description: 'CoreAsia LMS acts as the first proving ground for workflow quality, market fit, and delivery discipline.',
          icon: 'lucide:graduation-cap',
        },
        {
          year: 'Build',
          title: 'Product Ecosystem Rollout',
          description: 'Pantau and LeadKu are being prepared in stages so CoreAsia grows as a real product ecosystem, not a single-product story.',
          icon: 'lucide:boxes',
        },
        {
          year: 'Scale',
          title: 'Strategic Partnership Expansion',
          description: 'Once the product foundation is stronger, CoreAsia will expand into more mature venture collaboration and enterprise execution.',
          icon: 'lucide:handshake',
        },
      ],
    },
    leadership: {
      title: 'Leadership',
      subtitle: 'Founder-led direction with pragmatic execution',
      name: 'Dedi - Founder & Principal Tech Lead',
      description:
        'CoreAsia is being built directly by its founder with a focus on product foundation, delivery quality, and realistic monetization instead of performative scale.',
      chips: ['Founder-Led', 'Product Strategy', 'Execution-First'],
    },
    readyCTA: {
      title: 'Ready to strengthen your digital operations?',
      subtitle:
        'Discuss your product direction, delivery model, or operational challenge with the CoreAsia team.',
      ctaPrimary: 'Contact Us',
      ctaSecondary: 'WhatsApp',
    },
  },
  pricing: {
    title: 'Product Subscription Pricing',
    description:
      'Compare CoreAsia product subscription plans. Cost estimates for website and web application services are on the service pages. Free consultation.',
    hero: {
      title: 'Choose the right plan <span class="ca-gradient-text">for your organization</span>',
      subtitle:
        'From lean certification teams to enterprise programs, we provide options that match launch speed, operational needs, and growth targets.',
    },
    faq: {
      title: 'Frequently Asked Questions',
      intro: 'Still need clarification? Reach out through our',
      contactCta: 'contact page',
      items: [
        {
          question: 'Is there a free trial?',
          answer:
            'Yes. The Starter plan includes a 14-day trial so your team can evaluate the core workflow without upfront commitment.',
        },
        {
          question: 'How do plan upgrades or downgrades work?',
          answer:
            'Plans can be adjusted based on operational changes, and the update will follow the next billing cycle.',
        },
        {
          question: 'Is our data secure?',
          answer:
            'Tenant access is isolated logically, operational access is controlled, and backups are handled on a recurring basis.',
        },
        {
          question: 'Can we request custom features?',
          answer:
            'Yes. Custom requirements are usually scoped through enterprise delivery or a separate implementation discussion.',
        },
        {
          question: 'What payment options are available?',
          answer:
            'Payment terms depend on the service model. Our team will explain invoice and payment options during consultation.',
        },
      ],
    },
    allPlansInclude:
      'All plans include SSL, recurring backups, and technical support for baseline operational needs.',
    services: {
      title: 'Looking for website development pricing?',
      description: 'The plans above are product subscriptions. Cost estimates for website and web application work are on the service pages below.',
      websiteCta: 'Website Cost Estimates',
      webAppCta: 'Custom Web App Service',
    },
    cta: {
      title: 'Ready to digitize your certification workflow?',
      subtitle:
        'Start with a trial or discuss your organizational needs before choosing the most suitable plan.',
      primary: 'Start Free Trial',
      secondary: 'Talk First',
    },
    schema: {
      name: 'CoreAsia Pricing',
      description: 'CoreAsia pricing page for LMS plans, trial options, and enterprise needs.',
    },
  },
  register: {
    title: 'Create a New Account',
    description:
      'Create a CoreAsia LMS account for your organization and start provisioning your workspace without a manual setup process.',
    kicker: 'Registration',
    backToPricing: 'Back to Pricing',
    hero: {
      title: 'Create a <span class="ca-gradient-text">new organization account</span>',
      subtitle: 'Setup takes around 5 minutes and can go live without manual provisioning.',
    },
    sections: {
      organization: 'Organization Details',
      admin: 'Administrator Account',
    },
    fields: {
      orgName: 'Organization Name',
      slug: 'Subdomain URL',
      orgType: 'Organization Type',
      fullName: 'Full Name',
      email: 'Email',
      phone: 'Phone Number',
      password: 'Password',
      confirmPassword: 'Confirm Password',
    },
    placeholders: {
      orgName: 'Nusantara Certification Ltd.',
      slug: 'your-organization',
      orgType: 'Choose organization type...',
      fullName: 'Your full name',
      email: 'name@organization.id',
      phone: '+62 812 3456 7890',
      password: 'Minimum 8 characters',
      confirmPassword: 'Repeat your password',
    },
    orgTypes: [
      { value: 'lsp', label: 'Professional Certification Body' },
      { value: 'training_center', label: 'Training Center' },
      { value: 'corporate', label: 'Corporate' },
    ],
    slug: {
      suffix: '.coreasia.id',
      helper: 'Lowercase letters and numbers only. Minimum 3 characters.',
      available: '{slug}.coreasia.id is available',
      usedSuggestion: 'Already taken. Try:',
    },
    validation: {
      orgNameRequired: 'Organization name is required',
      slugMin: 'Subdomain must be at least 3 characters',
      slugFormat: 'Only lowercase letters and numbers. No spaces, dashes, or special characters.',
      slugUnavailable: 'Subdomain is already taken',
      orgTypeRequired: 'Please choose an organization type',
      fullNameRequired: 'Full name is required',
      emailRequired: 'Email is required',
      emailInvalid: 'Invalid email format',
      phoneRequired: 'Phone number is required',
      passwordRequired: 'Password is required',
      passwordMin: 'Password must be at least 8 characters',
      confirmPasswordRequired: 'Please confirm your password',
      confirmPasswordMismatch: 'Passwords do not match',
      agreeRequired: 'You must agree to the Terms and Conditions',
    },
    payment: {
      unavailable: 'Payment status could not be loaded yet. Please refresh the page or contact our team.',
      provisioning: 'Payment has been received. Your workspace is being prepared and this page will update automatically.',
      failed: 'Payment has not been completed successfully. You can continue the payment from the checkout link.',
      review: 'Your payment is currently under review by the payment gateway. Please wait a moment.',
      pending: 'Registration has been recorded. Please continue payment to activate your workspace.',
      continuePayment: 'Continue Payment',
    },
    success: {
      createdTitle: 'Registration Successful!',
      readyTitle: 'Workspace Ready!',
      defaultMessage: 'The organization account {orgName} has been created.',
      subdomainLabel: 'Your subdomain URL:',
      backHome: 'Back to Home',
    },
    submit: {
      idle: 'Create Account',
      loading: 'Creating Account...',
    },
    passwordStrength: {
      weak: 'Weak',
      fair: 'Fair',
      good: 'Good',
      strong: 'Strong',
      matched: 'Passwords match',
    },
    consent: {
      prefix: 'I agree to the',
      terms: 'Terms & Conditions',
      and: 'and',
      privacy: 'Privacy Policy',
    },
    summary: {
      selectedPlan: 'Selected Plan',
      changePlan: 'Change Plan',
      chooseOther: 'Choose Another Plan',
      trustSignals: [
        'Encrypted data with recurring daily backups',
        'Setup in minutes with immediate activation',
        'Technical support via WhatsApp',
        'No credit card required for trial',
      ],
    },
    schema: {
      name: 'CoreAsia LMS Registration',
      description: 'Tenant registration page for creating a new CoreAsia LMS workspace.',
    },
  },
  solutions: {
    lms: {
      title: 'SaaS LMS Platform - Online Certification Solution',
      description:
        'Launch your digital academy faster with an all-in-one platform for certification workflow, online exams, and digital certificates.',
      kicker: 'SaaS LMS for Certification',
      hero: {
        title: 'White-label LMS for <span class="ca-gradient-text">online certification</span> that is ready to sell.',
        subtitle:
          'An end-to-end solution for registration, assessment, and digital certificates designed for operational teams that need clean workflows across mobile and desktop.',
        ctaPrimary: 'Request Demo',
        ctaSecondary: 'WhatsApp Sales',
        chips: ['Digital APL-01 & APL-02', 'CBT + essay grading', 'QR certificate validation'],
      },
      detailedFeatures: [
        {
          title: 'Proctored Online Exams',
          description: 'Online exam workflow with proctoring-ready controls to help maintain assessment integrity.',
          icon: 'lucide:shield-alert',
        },
        {
          title: 'Digital Certificates',
          description: 'Issue digital certificates that are easier to validate and protect from misuse.',
          icon: 'lucide:award',
        },
        {
          title: 'Hybrid Class Management',
          description: 'Manage online and offline class operations through a unified workflow.',
          icon: 'lucide:users',
        },
        {
          title: 'Analytics & Reporting',
          description: 'Track participant progress and operational performance through centralized reporting.',
          icon: 'lucide:bar-chart-3',
        },
      ],
      features: [
        'Fraud-resistant digital certificates',
        'White-label delivery',
        'Automated payment invoicing',
      ],
      cta: {
        title: 'Ready to upgrade your training system?',
        subtitle: 'Our team can help you scope setup, migration, and the best rollout path for your organization.',
        button: 'Contact Sales',
      },
    },
    pantau: {
      title: 'Pantau - Website Analytics Dashboard & SEO Monitoring Indonesia',
      description:
        'Pantau is an Indonesian website monitoring dashboard combining Google Analytics 4, Search Console, keyword ranking, SEO audit, AI assistant, and automated PDF reports. Free to start.',
      kicker: 'Website Analytics Dashboard',
      hero: {
        title:
          'All your website data in <span class="ca-gradient-text">one dashboard that just makes sense</span>.',
        subtitle:
          'Pantau combines Google Analytics, Search Console, leads, automated reports, and AI assistant — so your team can focus on decisions, not data collection.',
        ctaPrimary: 'Try Pantau Free',
        ctaSecondary: 'WhatsApp',
        chips: ['GA4 + GSC', 'Auto PDF Reports', 'AI Assistant', 'Leads & CRM'],
      },
      detailedFeatures: [
        {
          title: 'Google Analytics & Search Console',
          description: 'See sessions, users, page views, bounce rate, clicks, impressions, CTR, and average position in one unified view.',
          icon: 'lucide:bar-chart-3',
        },
        {
          title: 'Automated PDF Reports',
          description: 'Generate website performance reports in PDF format. Schedule weekly, monthly, or quarterly delivery via email.',
          icon: 'lucide:file-text',
        },
        {
          title: 'Leads Management',
          description: 'Manage prospects from multiple sources. Receive leads via webhook from forms, CRM, or other platforms automatically.',
          icon: 'lucide:users',
        },
        {
          title: 'AI Assistant (Dexter)',
          description: 'Ask anything about your website performance. AI helps analyze data and provides actionable recommendations.',
          icon: 'lucide:sparkles',
        },
        {
          title: 'PageSpeed Monitoring',
          description: 'Track PageSpeed Insights scores regularly. Get notified when website performance drops.',
          icon: 'lucide:gauge',
        },
        {
          title: 'Multi-Website & Team',
          description: 'Manage multiple websites in one account. Invite team members with different roles for structured collaboration.',
          icon: 'lucide:globe',
        },
        {
          title: 'Keyword & Page Analysis',
          description: 'Identify the most impactful keywords and pages. Discover untapped SEO opportunities.',
          icon: 'lucide:search',
        },
        {
          title: 'Admin Panel & Billing',
          description: 'Full admin panel to manage users, subscription plans, API usage, broadcast notifications, and audit logs.',
          icon: 'lucide:settings',
        },
      ],
      pricing: {
        label: 'Pricing',
        title: 'Transparent pricing, starting from free',
        subtitle: 'Choose the plan that fits your website count and team needs.',
        plans: [
          {
            name: 'Starter',
            price: 'Free',
            description: 'Start monitoring your website performance.',
            features: ['1 Website', '7-day data', '3 AI queries per day', '15 Keyword Rankings', 'Analytics Dashboard'],
          },
          {
            name: 'Professional',
            price: 'Rp 250,000/mo',
            description: 'Deep analytics for professionals.',
            popular: true,
            features: ['5 Websites', '90-day data', 'Full GA4 + GSC', '30 AI queries per day', '100 Keyword Rankings', '3 SEO Audits per month', 'PDF & Excel Export', '3 Team Members'],
          },
          {
            name: 'Business',
            price: 'Rp 600,000/mo',
            description: 'Complete solution for agencies and businesses.',
            features: ['15 Websites', '180-day data', '60 AI queries per day', '300 Keyword Rankings', '10 SEO Audits per month', 'Custom Report Schedule', '10 Team Members'],
          },
          {
            name: 'Enterprise',
            price: 'Rp 1,500,000/mo',
            description: 'Manage multiple clients with full features.',
            features: ['30 Websites', '365-day data', '150 AI queries per day', '500 Keyword Rankings', '20 SEO Audits per month', 'API Access', '25 Team Members', 'Priority Support'],
          },
          {
            name: 'Self-Hosted',
            price: 'Contact Us',
            description: 'Deploy on your own servers.',
            features: ['Unlimited Websites', 'Unlimited Data Retention', 'Unlimited AI Queries', 'Full Source Code', 'Custom Domain & Branding', 'Dedicated Support'],
          },
        ],
      },
      audience: {
        label: 'Best Fit',
        title: 'Who gets the most value from Pantau',
        subtitle:
          'Designed for anyone who needs comprehensive web monitoring that stays easy to understand.',
        items: [
          {
            icon: 'lucide:briefcase-business',
            title: 'Freelancers & consultants',
            description: 'Run performance audits, generate PDF reports for clients, and manage leads from multiple projects in one place.',
          },
          {
            icon: 'lucide:building-2',
            title: 'Digital agencies',
            description: 'Monitor dozens of client websites, automate reports, white-label dashboards, and keep team collaboration structured.',
          },
          {
            icon: 'lucide:megaphone',
            title: 'Owners & marketing teams',
            description: 'Read website performance without opening GA4 and GSC separately. Ask AI when you need deeper insight.',
          },
          {
            icon: 'lucide:store',
            title: 'Online businesses & e-commerce',
            description: 'Track traffic, conversions, and visitor sources. Receive leads from website forms directly in the dashboard.',
          },
        ],
      },
      workflow: {
        label: 'How It Works',
        title: 'Start monitoring in 3 steps',
        items: [
          {
            title: '1. Connect your website',
            description: 'Sign in with Google, then select the GA4 and Search Console properties you want to monitor. Setup done in 2 minutes.',
          },
          {
            title: '2. See the full picture',
            description: 'The dashboard instantly shows traffic, keywords, top pages, PageSpeed scores, and performance trends in real-time.',
          },
          {
            title: '3. Take action',
            description: 'Generate PDF reports, analyze with AI, manage incoming leads, and share insights with your team or clients.',
          },
        ],
      },
      cta: {
        title: 'Ready to monitor your website more effectively?',
        subtitle: 'Start free with the Starter plan. Upgrade anytime as your needs grow.',
        button: 'Try Pantau Free',
      },
    },
    downloader: {
      title: 'CoreAsia Download Manager (CADM): Fast Multi-Connection Downloads for macOS, Windows & Android',
      description:
        'CoreAsia Download Manager (CADM) for macOS (Apple Silicon), Windows 10/11, and Android 8.0+ (Google Play & Direct APK): fast multi-connection downloads, quality picker, MP3 audio extraction, local queue, and browser extensions with separate one-time Desktop and Android licenses.',
      kicker: 'CoreAsia Download Manager (CADM)',
      hero: {
        title:
          'Save media &amp; files from the web <span class="ca-gradient-text">in one click</span>.',
        subtitle:
          'CoreAsia Download Manager (CADM) runs on macOS (Apple Silicon), Windows 10/11, and Android 8.0+ (official Google Play & Direct APK) with fast multi-connection downloads, a quality picker, MP3 audio extraction, and a persistent local queue. Pick a one-time Desktop License (1 Mac + 1 Windows) or unlock Android Pro on Google Play.',
        ctaPrimary: 'Download for macOS',
        ctaSecondary: 'See Pricing',
        ctaMac: 'Download for macOS',
        ctaWin: 'Download for Windows',
        ctaAndroid: 'Get it on Google Play',
        ctaPlayStore: 'Get it on Google Play',
        playStoreLabel: 'Google Play',
        macArchNote: 'Apple Silicon (M1-M5)',
        directApkLabel: 'Direct APK',
        winBadge: 'Stable',
        androidBadge: 'Google Play',
        alsoOther: 'Also available for',
        chips: ['macOS · Windows · Android', '5-Day Free Trial', 'Multi-connection', 'Privacy-first'],
      },
      showcase: {
        label: 'App Preview',
        title: 'A fast workspace built for everyday downloads',
        subtitle:
          'Monitor live multi-connection throughput, organize your queue, and preview finished files in dark or light mode.',
        darkLabel: 'Dark Mode',
        lightLabel: 'Light Mode',
        alt: 'CoreAsia Download Manager (CADM) running normally with active multi-connection downloads',
        videoAriaLabel: 'CoreAsia Download Manager (CADM) walkthrough video',
        videoSummaryLabel: 'Video walkthrough summary',
        videoSummaryBody:
          '97-second walkthrough of CoreAsia Download Manager (CADM): capturing media from a browser extension or Android Share Sheet, picking video resolution or MP3 audio, accelerating large transfers with multi-connection streams, and previewing completed files locally in dark and light themes.',
      },
      workflowAside: {
        label: 'How It Works',
        title: 'Start downloading in 4 steps',
        installWinDesc:
          'Download the .exe installer from coreasia.id, run the setup wizard (per-user, no admin required), and launch the app. Try it free for 5 days.',
        installAndroidDesc:
          'Install CoreAsia Download Manager directly from Google Play on Android 8.0+ (or use the signed Direct APK from coreasia.id) and open the app. Try it free for 5 days.',
        step2AndroidTitle: '2. Share a link or open Media Grabber',
        step2AndroidDesc:
          'Send links straight from the Android Share Sheet, tap Quick Grab, or open pages inside the built-in Media Grabber to capture media & documents.',
        items: [
          {
            title: '1. Install & open the app',
            description:
              'Download the .dmg from coreasia.id, drag it to your Applications folder, then launch it. Try it free for 5 days.',
          },
          {
            title: '2. Install the browser extension',
            description:
              'Add the companion extension for Chrome, Edge, or Firefox so downloadable media is detected right inside your browser.',
          },
          {
            title: '3. Paste a link or use the extension',
            description:
              'Copy a URL into the app, share via Android Share Sheet, or let the extension detect media and forward it locally.',
          },
          {
            title: '4. Pick a quality & download',
            description:
              'Choose a resolution or extract MP3 audio, then let multi-connection acceleration finish the download fast. Everything stays organized in your queue & history.',
          },
        ],
      },
      features: {
        label: 'Key Features',
        title: 'Everything you need to download',
        subtitle:
          'From automatic media detection to audio extraction, CoreAsia Download Manager is built to make saving files from the web fast and tidy on Mac, Windows, and Android.',
        items: [
          {
            title: 'Extension & Android Share Capture',
            description:
              'A companion extension for Chrome, Edge, and Firefox on desktop plus Android Share Sheet, Quick Grab, and built-in Media Grabber capture media locally on your device.',
            icon: 'lucide:wand-sparkles',
          },
          {
            title: 'Quality Picker',
            description:
              'Choose the video resolution you want before downloading, from space-saving sizes to the highest quality available.',
            icon: 'lucide:settings-2',
          },
          {
            title: 'Fast Multi-connection Downloads',
            description:
              'Opens parallel connections so large files finish significantly faster than single-stream browser downloads, with automatic resume when interrupted.',
            icon: 'lucide:zap',
          },
          {
            title: 'MP3 Audio Extraction',
            description:
              'Grab just the audio and save it as MP3. Ideal for podcasts, lectures, or study material without the video.',
            icon: 'lucide:music',
          },
          {
            title: 'Saved Queue & History',
            description:
              'Line up multiple downloads in a persistent queue that survives app restarts. History stays local on your device so past files are always easy to find.',
            icon: 'lucide:list-checks',
          },
          {
            title: 'One-Time License per Platform',
            description:
              'Pay only for the platform you use: a Desktop License covers 1 Mac (Apple Silicon) + 1 Windows PC, while a standalone Android License covers 1 Android 8.0+ phone. No subscription.',
            icon: 'lucide:laptop',
          },
        ],
      },
      workflow: {
        label: 'How to Use',
        title: 'From a web page to a saved file',
        subtitle:
          'Four simple steps: set it up once on Mac, Windows, or Android, then save files straight from your favorite browser or mobile apps.',
        installWinDesc:
          'Download the .exe installer and follow the setup wizard (per-user, no admin). Try it free for 5 days.',
        installAndroidDesc:
          'Install straight from Google Play on Android 8.0+ (or download the signed Direct APK from coreasia.id). Try it free for 5 days.',
        step2AndroidTitle: 'Use Share Sheet or Media Grabber',
        step2AndroidDesc:
          'On Android, share links straight to CoreAsia via the Share Sheet, tap Quick Grab, or capture files using the built-in Media Grabber.',
        steps: [
          {
            title: 'Install the app',
            description:
              'Download the .dmg and drag it to your Applications folder. Try it free for 5 days.',
          },
          {
            title: 'Install the browser extension',
            description:
              'Add the companion extension for Chrome, Edge, or Firefox so media can be captured straight from the page.',
          },
          {
            title: 'Click in your browser',
            description:
              'Open any page with downloadable media and click CA Download. The extension can also capture in-browser file exports automatically.',
          },
          {
            title: 'Pick a quality & download',
            description:
              'Set the file name & quality (or MP3 audio), then hit Download. Multi-connection acceleration finishes it fast.',
          },
        ],
      },
      platforms: {
        label: 'Platform',
        title: 'Available on macOS, Windows & Android',
        subtitle:
          'CoreAsia Download Manager runs on macOS (Apple Silicon), Windows 10/11 (64-bit), and Android 8.0+ (Google Play & Direct APK) with separate Desktop and Android licenses.',
        recommendedBadge: 'Your Device',
        items: [
          {
            os: 'macos',
            title: 'macOS (Apple Silicon)',
            specs: 'M1-M5 · macOS 14+ · .dmg',
            description:
              'Available now for Apple Silicon Macs (M1 through M5, macOS 14+). Download the .dmg directly from coreasia.id and get started in minutes.',
            icon: 'lucide:apple',
            badge: 'Available',
            ctaLabel: 'Download .dmg',
            available: true,
          },
          {
            os: 'windows',
            title: 'Windows 10 / 11 (64-bit)',
            specs: '64-bit · Per-user · .exe',
            description:
              'Per-user .exe installer requiring no admin rights, delivering the same fast multi-connection engine and shared Desktop license key as macOS.',
            icon: 'lucide:monitor',
            badge: 'Available',
            ctaLabel: 'Download .exe',
            available: true,
          },
          {
            os: 'android',
            title: 'Android 8.0+ (Google Play & Direct APK)',
            specs: 'Android 8.0+ · Google Play & arm64-v8a .apk',
            description:
              'Officially available on Google Play Store with one-time Pro unlock, plus signed Direct APK from coreasia.id with SHA-256 verified self-updates.',
            icon: 'lucide:smartphone',
            badge: 'Google Play & APK',
            ctaLabel: 'Download .apk',
            playStoreCta: 'Get it on Google Play',
            available: true,
          },
        ],
      },
      directApkGuide: {
        title: 'How to Install Direct APK',
        badge: 'Android 8.0+ · arm64-v8a',
        toggleShow: 'Show install guide',
        toggleHide: 'Hide install guide',
        whyTitle: 'Why Direct APK from coreasia.id?',
        whyBody:
          'Distributing our signed Direct APK straight from coreasia.id lets us ship faster releases with full multi-connection and media-capture capabilities, zero ads, and zero third-party trackers.',
        steps: [
          {
            title: 'Download the official APK from coreasia.id',
            body: 'Tap "Direct APK" or "Or download Direct APK (.apk)" on this page to download CoreAsia-Download-Manager.apk directly from our official asset host assets.coreasia.id.',
          },
          {
            title: 'Allow "Install unknown apps"',
            body: 'Open the downloaded .apk from your notification shade or Files app. When Android prompts you, tap Settings and toggle on "Allow from this source" for your browser.',
          },
          {
            title: 'Install & start your 5-day free trial',
            body: 'Tap Install and launch CoreAsia Download Manager. Every core feature works immediately for 5 days with no account, or activate your Android License.',
          },
        ],
        updaterTitle: 'Verified Built-in Auto-Updater (SHA-256 & APK Signature)',
        updaterBody:
          'Future updates install cleanly from inside the app. The built-in updater verifies both the SHA-256 file digest and the APK signing certificate before prompting you to update.',
      },
      pricing: {
        label: 'Pricing',
        title: 'Simple pricing, no subscription',
        subtitle:
          'Try every feature free for 5 days. Then unlock a one-time Lifetime License for Desktop (1 Mac + 1 Windows) or standalone Android (1 device).',
        popularLabel: '1 Mac + 1 Windows',
        androidLabel: '1 Android Device',
        soonLabel: 'Coming soon',
        refundNote: 'Desktop & Android licenses sold separately · CoreAsia Download Manager (CADM).',
        idrCheckout: null,
        androidIdrCheckout: null,
        androidStandby: {
          cta: 'Get it on Google Play',
          ctaApk: 'Or download Direct APK (.apk)',
          note: 'Unlock CoreAsia Download Manager Pro on Android directly via Google Play Billing (one-time purchase, 5-day free trial).',
        },
        plans: [
          {
            name: 'Free Trial',
            action: 'download',
            price: '5 Days',
            description: 'Try every feature on macOS, Windows, or Android at no cost. Activate a license when the trial ends.',
            features: [
              'Full access for 5 days',
              'No credit card or account required',
              'Available for macOS, Windows & Android',
              'All core features, extensions & Share Sheet included',
            ],
            cta: 'Start Free Trial',
          },
          {
            name: 'Desktop License',
            action: 'buy_desktop',
            price: '$29',
            description: 'One-time payment, no recurring subscription. Covers 1 Mac (Apple Silicon) + 1 Windows PC.',
            popular: true,
            features: [
              'One-time payment, no subscription',
              '1 Mac (Apple Silicon) + 1 Windows PC',
              'Chrome, Edge & Firefox extensions + all v2.x updates',
              'Self-service device transfer & instant activation',
            ],
            cta: 'Buy Desktop ($29)',
          },
          {
            name: 'Android License',
            action: 'buy_android',
            price: '$12',
            description: 'One-time payment, no subscription. Standalone license for 1 Android 8.0+ phone (Google Play & Direct APK).',
            android: true,
            features: [
              'One-time payment for 1 Android phone',
              'Share Sheet, Quick Grab & 4-category Media Grabber',
              '14-day offline grace & SHA-256 verified auto-updates',
              'Transferable 1x/30 days & instant activation',
            ],
            cta: 'Buy Android ($12)',
          },
        ],
      },
      privacy: {
        label: 'Privacy & License',
        title: 'Built to respect your privacy',
        items: [
          {
            title: 'Per-Platform License Activation',
            description:
              'Desktop licenses activate 1 Mac + 1 Windows PC, and Android licenses activate 1 Android phone independently. Both support self-service device transfers from Settings.',
            icon: 'lucide:shield-check',
          },
          {
            title: 'Privacy-friendly',
            description:
              'Your download history, URLs, and files stay strictly on your device. Everything runs locally on your computer and Android phone.',
            icon: 'lucide:lock',
          },
          {
            title: 'CoreAsia Download Manager (CADM)',
            description:
              'Need help recovering a license key, switching devices, or troubleshooting? Contact CoreAsia Download Manager support at hello@coreasia.id.',
            icon: 'lucide:badge-check',
          },
        ],
      },
      related: {
        title: 'Related Products',
        items: [
          {
            title: 'Pantau by CoreAsia',
            description: 'Website analytics & SEO monitoring dashboard',
            icon: 'lucide:bar-chart-3',
            to: '/products/pantau',
          },
          {
            title: 'Build by CoreAsia',
            description: 'Custom website & web app development services',
            icon: 'lucide:code-2',
            to: '/products/build',
          },
          {
            title: 'All Products',
            description: 'Explore the CoreAsia product & service ecosystem',
            icon: 'lucide:boxes',
            to: '/products',
          },
        ],
      },
      cta: {
        title: 'Ready to save media & files from the web faster?',
        subtitle:
          'Download CoreAsia Download Manager for macOS (Apple Silicon), Windows 10/11, or Android 8.0+ on Google Play (Direct APK also available) and try it free for 5 days.',
        ctaPrimary: 'Start 5-Day Free Trial',
        ctaSecondary: 'hello@coreasia.id',
        faqLabel: 'FAQ & Guide',
        changelogLabel: 'Changelog',
        recoverLabel: 'Recover License',
        termsPrefix: 'By downloading, you agree to the CoreAsia Download Manager',
        termsLabel: 'Terms',
        termsAnd: '&amp;',
        privacyLabel: 'Privacy',
        refundLabel: 'Refund',
        termsSuffix: '.',
      },
    },
    mounter: {
      title: 'CoreAsia Mounter — NTFS for Mac: Write to NTFS Drives on Apple Silicon',
      description:
        'CoreAsia Mounter unlocks write access to NTFS drives on Apple Silicon Macs. Plug in a drive — it is detected and mounted automatically, ready to write from the menu bar. Reading NTFS is free forever; write access is a $25 one-time lifetime purchase.',
      kicker: 'NTFS for Mac',
      hero: {
        title:
          'CoreAsia Mounter — write to NTFS drives on <span class="ca-gradient-text">Apple Silicon Macs</span>.',
        subtitle:
          'Plug in a drive and everything just works — it is detected, mounted, and ready to write from the menu bar, automatically. No complicated setup, no changes to your Mac. Reading NTFS is free forever.',
        ctaPrimary: 'Download Free for macOS',
        ctaSecondary: 'Buy $25 Lifetime',
        chips: ['macOS Tahoe · Apple Silicon', 'Auto-mount', 'One-time payment, lifetime'],
      },
      pain: {
        label: 'Problem → Solution',
        title: 'NTFS drive stuck in read-only on your Mac?',
        items: [
          {
            title: 'The problem: NTFS is read-only on macOS',
            description:
              'macOS opens NTFS drives for reading only. Want to save, edit, or delete files directly on the drive? Denied.',
          },
          {
            title: 'The old ways: messy & risky',
            description:
              'Other solutions require fiddling with your Mac’s settings, error-prone technical steps, or subscriptions that keep charging every year.',
          },
          {
            title: 'The solution: CoreAsia Mounter',
            description:
              'One lightweight menu bar app: plug in the drive and your NTFS drive is ready to write — automatic, safe, hassle-free.',
          },
        ],
      },
      security: {
        label: 'Highlights',
        title: 'Effortless up front, safe underneath',
        subtitle:
          'All the technical complexity is handled behind the scenes — you just plug in your drive and get to work.',
        items: [
          {
            title: 'Auto-mount',
            description:
              'Every NTFS drive you plug in is recognized and mounted automatically. Set it up once, and it is always ready.',
            icon: 'lucide:zap',
          },
          {
            title: 'Your Mac stays protected',
            description:
              'Nothing to change, nothing to switch off. Your Mac’s built-in protections keep working exactly as they should.',
            icon: 'lucide:shield-check',
          },
          {
            title: 'No technical steps',
            description:
              'No commands to type, no restarts. Everything happens from the menu bar with a single click.',
            icon: 'lucide:mouse-pointer-click',
          },
          {
            title: 'Your data stays put',
            description:
              'No reformatting, no shuffling files around — your drive and everything on it stays intact and still works on Windows.',
            icon: 'lucide:hard-drive',
          },
        ],
        engine: {
          badge: 'Reliable',
          title: 'Install once, works continuously',
          description:
            'CoreAsia Mounter runs quietly in your menu bar and keeps getting updates for the latest macOS. Need a hand? Our team responds quickly over email.',
        },
      },
      workflow: {
        label: 'How It Works',
        title: 'Plug in → enable → write. The rest is automatic.',
        subtitle:
          'No complicated setup. Install once, and every NTFS drive is instantly ready — mounted automatically every time you plug it in.',
        steps: [
          {
            title: 'Plug in the drive',
            description:
              'Connect an NTFS hard drive or SSD to your Mac. CoreAsia Mounter recognizes it instantly — no need to even open the app.',
          },
          {
            title: 'Enable write mode',
            description:
              'One click from the menu bar and write mode is on. From then on, the drive mounts automatically every time you plug it in — no restarts, no repeats.',
          },
          {
            title: 'Start writing',
            description:
              'Copy, edit, rename, and delete files on the NTFS drive like any regular drive. Done? Eject as usual.',
          },
        ],
      },
      pricing: {
        label: 'Pricing',
        title: 'Read free forever, write for a one-time $25',
        subtitle:
          'Not a subscription. Try write access free for 1 day; after the trial ends, reading NTFS stays free forever. Checkout via Gumroad — IDR pricing appears automatically at checkout.',
        popularLabel: 'Most Popular',
        plans: [
          {
            name: 'Free Reading',
            price: 'Free',
            description:
              'Read and copy files from NTFS drives — free forever, even after the trial ends.',
            features: [
              'Read NTFS drives with no time limit',
              'No license, no cost',
              'Stays active after the trial ends',
            ],
            cta: 'Get the App',
          },
          {
            name: '1-Day Trial',
            price: '1 Day',
            description:
              'Full unlock: every write feature active for one full day so you can put it to the test.',
            features: [
              'All write features active',
              'Valid for one full day',
              'After the trial, reading stays free',
            ],
            cta: 'Start Free 1-Day Trial',
          },
          {
            name: 'Lifetime License',
            price: '$25',
            popular: true,
            description:
              'Pay once, use forever — not a subscription. IDR pricing appears automatically at Gumroad checkout.',
            features: [
              'One-time payment, no subscription',
              'All write features, forever',
              'Auto-mount every time you plug in',
              'License key delivered via email',
              'Secure checkout via Gumroad',
            ],
            cta: 'Buy $25 Lifetime',
          },
        ],
      },
      faq: {
        label: 'FAQ',
        title: 'Frequently asked questions',
        subtitle: 'Still have questions? Email us at support@coreasia.id.',
        items: [
          {
            question: 'Which Macs and macOS versions are supported?',
            answer:
              'CoreAsia Mounter is built and tested for Apple Silicon Macs (M-series chips) running macOS Tahoe. Support for future macOS versions will follow through updates.',
          },
          {
            question: 'Is my data safe when writing to NTFS drives?',
            answer:
              'CoreAsia Mounter’s write support is built on technology that has been proven for years and is widely used across platforms. That said, no software is 100% risk-free: as with any storage media, make it a habit to back up important data before writing to any drive.',
          },
          {
            question: 'How do I activate after purchasing?',
            answer:
              'After a successful payment, your license key is sent automatically to your email. Open CoreAsia Mounter, enter the license key, and write access is unlocked instantly.',
          },
          {
            question: 'Can I pay from Indonesia?',
            answer:
              'Yes. Gumroad checkout accepts online debit cards such as Jago, Jenius, or blu, plus PayPal. Prices are shown in IDR automatically at checkout. QRIS is not available yet.',
          },
          {
            question: 'How is this different from free or subscription NTFS apps?',
            answer:
              'Free workarounds usually involve complicated technical steps and tend to break after macOS updates. Subscription apps keep charging every year. CoreAsia Mounter is effortless from day one — auto-mount, a single $25 payment for lifetime use, and your Mac stays exactly as secure as it was.',
          },
          {
            question: 'What is the refund policy?',
            answer:
              'Purchases are processed by Gumroad as the merchant of record, so refunds follow Gumroad’s standard policy.',
          },
        ],
      },
      related: {
        title: 'Related Products',
        items: [
          {
            title: 'CoreAsia Download Manager',
            description: 'Download manager for macOS, Windows & Android (separate Desktop & Android licenses)',
            icon: 'lucide:download',
            to: '/products/downloader',
          },
          {
            title: 'Pantau by CoreAsia',
            description: 'Website analytics & SEO monitoring dashboard',
            icon: 'lucide:bar-chart-3',
            to: '/products/pantau',
          },
          {
            title: 'All Products',
            description: 'Explore the CoreAsia product & service ecosystem',
            icon: 'lucide:boxes',
            to: '/products',
          },
        ],
      },
      cta: {
        title: 'Ready to write to your NTFS drives?',
        subtitle:
          'Try it free for 1 day with every write feature unlocked. After the trial ends, reading NTFS stays free forever.',
        ctaPrimary: 'Download Free for macOS',
        ctaSecondary: 'support@coreasia.id',
        note: 'Purchases are processed by Gumroad as the merchant of record. IDR pricing appears automatically at checkout.',
      },
    },
    beres: {
      title: 'CoreAsia Beres - Compress Application Files & Clean Up WhatsApp Numbers',
      description:
        'Four tools for tidying up files and phone numbers. Photo and PDF compression is free with no account, plus BerkasKilat for complete CPNS, SNBT, and SPMB application files.',
      kicker: 'CoreAsia Beres',
      hero: {
        title: 'Upload rejected because the <span class="ca-gradient-text">file size is wrong</span>?',
        subtitle:
          'Four tools for tidying up your files and phone numbers. Two are free forever, two are a single QRIS payment. None of them ask you to create an account.',
        ctaPrimary: 'Open CoreAsia Beres',
        ctaSecondary: 'See pricing',
        chips: [
          'No account needed',
          'Pay by QRIS, no subscription',
          'Files deleted automatically',
        ],
      },
      pain: {
        label: 'Problems it solves',
        title: 'The upload failures that happen most',
        items: [
          {
            title: 'A 3.4 MB photo against a 200 KB limit',
            description:
              'Compress it carelessly and it turns blocky and gets rejected again. What you need is just under the target, at a quality that still passes.',
          },
          {
            title: 'Every institution sets its own rules',
            description:
              'Diplomas, transcripts, and ID cards each carry their own size limits. Adjusting them one by one takes time, and announcements are sometimes revised midway.',
          },
          {
            title: 'A messy list of numbers',
            description:
              'A mix of 08xx, +62, and stray spaces, duplicates included. Import it into WhatsApp and half of it fails.',
          },
        ],
      },
      tools: {
        label: 'What is inside',
        title: 'Four tools, two of them free',
        subtitle:
          'The free tools have no usage limit and will not turn paid. Payment only covers bulk work.',
        items: [
          {
            name: 'Photo Compression',
            price: 'Free',
            audience: 'Anyone, no account',
            description:
              'ID photos or scanned cards brought just under the KB target without turning blocky.',
          },
          {
            name: 'PDF Compression',
            price: 'Free',
            audience: 'Anyone, no account',
            description:
              'Scanned diplomas or transcripts shrunk until they clear the institution upload limit.',
          },
          {
            name: 'BerkasKilat',
            price: 'Rp15,000 for 3 day access',
            audience: 'CPNS, SNBT, and SPMB applicants',
            description:
              'A complete set of application files adjusted in one pass using official institution presets. You get a single ZIP holding the files, a checklist, and a per-file report. Repeat as often as you like while access lasts.',
          },
          {
            name: 'RapiKontak',
            price: 'Rp10,000 for 1 credit',
            audience: 'Sellers and group admins',
            description:
              'Phone lists normalised to the 62 format, duplicates and invalid numbers removed, exported as CSV and VCF ready to import. One credit covers up to 10,000 numbers.',
          },
        ],
      },
      workflow: {
        label: 'How it works',
        title: 'Three steps, no surprises',
        steps: [
          {
            title: 'Pick a tool, then pay',
            description:
              'Scan the QRIS code from any e-wallet or mobile banking app. No account to create and no card number to enter.',
          },
          {
            title: 'Your activation code appears',
            description:
              'The moment payment lands, the code shows on screen. Keep it, that is your proof of purchase.',
          },
          {
            title: 'Paste the code and start',
            description:
              'Access is counted from when the code is redeemed, not from when payment arrives. Pay today and redeem next week, and you still get the full period.',
          },
        ],
      },
      pricing: {
        label: 'Pricing',
        title: 'Pay once, no subscription',
        subtitle:
          'No card is stored, there is no monthly bill, and nothing runs quietly in the background. Every purchase stands on its own.',
        plans: [
          {
            name: 'BerkasKilat',
            price: 'Rp15,000',
            unit: '3 day access',
            description: 'Application files, with size presets per institution.',
          },
          {
            name: 'RapiKontak',
            price: 'Rp10,000',
            unit: '1 credit, or Rp40,000 for 5 credits',
            description: 'Up to 10,000 numbers per run. Credits do not expire monthly.',
          },
          {
            name: 'Bulk Compression',
            price: 'Rp5,000',
            unit: '30 files',
            description: 'Dozens of photos or PDFs at once, delivered as one ZIP.',
          },
        ],
        note: 'If you only have one file, there is no reason to pay. Use the free compression tool.',
      },
      faq: {
        label: 'Questions',
        title: 'What people ask before paying',
        items: [
          {
            question: 'Why is BerkasKilat sold per day instead of per run?',
            answer:
              'Because preparing application files rarely finishes on the first try. Institution announcements are sometimes revised mid-season, and you may need to redo everything at a different size. Priced per run, you would hesitate to try again, and trying again is exactly what you need.',
          },
          {
            question: 'How many numbers does one RapiKontak credit cover?',
            answer:
              'One credit covers one run, and one run holds up to 10,000 numbers. A list of 8,000 rows still counts as a single credit.',
          },
          {
            question: 'Is there a subscription or auto-renewal?',
            answer:
              'No. No card is stored and there is no monthly bill. Every purchase stands on its own.',
          },
          {
            question: 'How long are my files kept?',
            answer:
              'Files are deleted automatically once processing finishes. The tools work without an account, so no upload history is attached to your identity.',
          },
        ],
      },
      cta: {
        title: 'Need your files sorted right now?',
        subtitle:
          'The free compression tools work immediately without an account. The paid ones take a single QRIS payment.',
        button: 'Open CoreAsia Beres',
      },
    },
    custom: {
      title: 'Build by CoreAsia - Custom Web Development & Web App Services',
      description:
        'Custom web development services by CoreAsia. Landing pages, company profiles, online stores, CRM, and internal systems built around your business needs.',
      kicker: 'Digital Build Service',
      hero: {
        title:
          'Build websites and web apps that <span class="ca-gradient-text">truly fit your business needs</span>.',
        subtitle:
          'From lead-focused landing pages and internal web apps to scalable SaaS platforms. We deliver from concept, design, and development through launch.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'WhatsApp',
        chips: ['Website', 'Web App', 'SaaS Platform', 'API Integration'],
      },
      pricing: {
        label: 'Cost Estimate',
        title: 'Estimated Investment',
        subtitle:
          'Final pricing depends on page count, workflow complexity, and required features. Use these starting ranges to plan your budget.',
        items: [
          {
            type: 'Landing Page',
            range: 'From Rp 3 million',
            description: 'Single conversion-focused promotional page, responsive on mobile and desktop, ready to capture leads.',
          },
          {
            type: 'Company Profile Website',
            range: 'From Rp 5 million',
            description: '3 to 7 pages, custom design aligned with your brand identity, and basic content management.',
          },
          {
            type: 'Online Store',
            range: 'From Rp 10 million',
            description: 'Product catalog, shopping cart, payment gateway, and shipping integration.',
          },
          {
            type: 'Custom Web App',
            range: 'From Rp 25 million',
            description: 'Dashboards, client portals, CRM, or internal systems built around your team workflow.',
          },
        ],
        note: 'Net pricing with official PT Inti Asia Teknologi invoice. Fixed quotes are confirmed in writing after scope alignment.',
        portfolioCta: 'View Project Portfolio',
      },
      detailedFeatures: [
        {
          title: 'Website & Landing Page',
          description: 'Fast, SEO-friendly, conversion-optimized professional websites. Perfect for company profiles, products, or campaigns.',
          icon: 'lucide:monitor',
        },
        {
          title: 'Web Application',
          description: 'Custom web apps for dashboards, portals, booking systems, inventory, or other operational needs.',
          icon: 'lucide:layout-dashboard',
        },
        {
          title: 'SaaS Platform',
          description: 'Build SaaS products from scratch with multi-tenant architecture, billing, and infrastructure ready to scale.',
          icon: 'lucide:cloud',
        },
        {
          title: 'API & System Integration',
          description: 'Connect your systems with payment gateways, CRM, ERP, Google APIs, or other third-party services.',
          icon: 'lucide:plug',
        },
        {
          title: 'Mobile-Responsive Design',
          description: 'Every project is built mobile-first. Looks perfect on all screen sizes.',
          icon: 'lucide:smartphone',
        },
        {
          title: 'Maintenance & Support',
          description: 'After launch, we stay with you through regular maintenance, monitoring, and feature updates as needed.',
          icon: 'lucide:wrench',
        },
      ],
      process: {
        label: 'Process',
        title: 'From idea to product in 4 stages',
        items: [
          {
            title: '1. Discovery & consultation',
            description: 'We understand your business needs, target users, and goals. From here we determine scope, timeline, and the right technology.',
          },
          {
            title: '2. Design & prototyping',
            description: 'Clean and modern UI/UX design. You can review and provide feedback before development begins.',
          },
          {
            title: '3. Development & testing',
            description: 'Built with clean engineering standards. Every milestone can be reviewed and tested together.',
          },
          {
            title: '4. Launch & maintenance',
            description: 'Production deployment, performance monitoring, and post-launch support to make sure everything runs smoothly.',
          },
        ],
      },
      audience: {
        label: 'Best Fit',
        title: 'Who should use this service',
        subtitle: 'Our custom development service is designed for various business needs, from startups to enterprise.',
        items: [
          {
            icon: 'lucide:rocket',
            title: 'Startups & founders',
            description: 'Validate your product idea with a fast-built MVP without having to recruit your own engineering team.',
          },
          {
            icon: 'lucide:building-2',
            title: 'Businesses going digital',
            description: 'Transform manual processes into more efficient and measurable digital systems.',
          },
          {
            icon: 'lucide:briefcase-business',
            title: 'Agencies & consultants',
            description: 'Need a development partner for client projects? We can be your extended team.',
          },
          {
            icon: 'lucide:shield-check',
            title: 'Enterprise & government',
            description: 'Custom systems with strict security and compliance standards, backed by complete documentation.',
          },
        ],
      },
      techStack: {
        label: 'Tech Stack',
        title: 'Technologies we use',
        subtitle: 'We are not tied to one stack. Here are technologies we often use, and we adapt to what your project requires.',
        items: [
          'Nuxt.js / Next.js',
          'Vue.js / React',
          'Go / Node.js',
          'Python / FastAPI',
          'PostgreSQL / MySQL',
          'Redis / MongoDB',
          'Docker & CI/CD',
          'Tailwind CSS',
          'TypeScript',
          'REST & GraphQL API',
          'AWS / GCP / VPS',
          'WordPress / Headless CMS',
        ],
        moreLabel: 'And other technologies based on your project needs',
      },
      cta: {
        title: 'Have a project idea? Let\'s discuss.',
        subtitle: 'Free consultation to discuss your needs, scope, and project estimates. No commitment required.',
        button: 'Free Consultation',
      },
    },
    leadku: {
      title: 'LeadKu - Multi-Workspace CRM for Teams That Need a Cleaner Pipeline',
      description:
        'LeadKu helps sales teams keep pipeline, activity, and reporting structured in a lighter multi-workspace CRM.',
      kicker: 'Multi-Workspace CRM',
      hero: {
        title:
          'Clean up your sales pipeline with a <span class="ca-gradient-text">lighter multi-workspace CRM</span>.',
        subtitle:
          'LeadKu is built for teams that need better sales visibility, clearer team activity, and reporting that does not feel heavy.',
        ctaPrimary: 'Start 7-Day Free Trial',
        ctaPricing: 'See Pricing & Plans',
        ctaSecondary: 'Talk to Us First',
        appNote: 'LeadKu runs on its own app:',
        chips: ['Pipeline visibility', 'Team activity tracking', 'Multi-workspace ready'],
      },
      pricing: {
        label: 'Pricing',
        planCta: 'Choose this plan',
        title: 'Plans that follow how your team grows',
        subtitle:
          'Start with a 7-day trial, then pick a plan based on the users and data you need. Save with longer commitments: 3 months -10%, 6 months -15%, 12 months -20%.',
        plans: [
          {
            name: 'Trial',
            price: 'Free',
            description: 'Try it for 7 days before deciding.',
            features: ['3 users', '500 contacts', '20 AI credits', 'Workspace ready to use', '7-day trial'],
          },
          {
            name: 'Personal',
            price: 'Rp 100,000/mo',
            description: 'For solo operators who just need a tidy pipeline.',
            features: ['1 user', '50 contacts', '10 AI credits/month', 'Visual pipeline', 'Quotations and invoices'],
          },
          {
            // Angka di sini WAJIB mengikuti katalog billing LeadKu. Lihat
            // catatan di content.id.ts.
            name: 'Starter',
            price: 'Rp 450,000/mo',
            listPrice: 'Rp 750,000',
            promo: 'Launch price',
            description: 'For teams just starting to organise sales.',
            features: ['3 users', '2,500 contacts', '100 AI credits/month', 'Visual pipeline', 'Activities & tasks', 'Quotations and invoices'],
          },
          {
            name: 'Pro',
            price: 'Rp 1,750,000/mo',
            description: 'For teams that want to win more often.',
            popular: true,
            features: ['6 users', '10,000 contacts', '500 AI credits/month', 'Everything in Starter', 'Products and price lists', 'Quotation/invoice templates'],
          },
          {
            name: 'Business',
            price: 'Rp 3,500,000/mo',
            description: 'For organisations operating at scale.',
            features: ['12 users', '50,000 contacts', '2,000 AI credits/month (fair use)', 'Everything in Pro', 'Light custom reporting', 'Priority support'],
          },
          {
            name: 'On-Premise',
            price: 'From Rp 100,000,000',
            description: 'Deploy on your own server.',
            features: ['Docker deployment', 'Database setup', 'Admin training', 'Maintenance 20-25%/year', 'Custom scope'],
          },
        ],
        note: 'Additional users Rp 150,000/user/month. Onboarding, data migration, and training are available as separate implementation packages.',
      },
      detailedFeatures: [
        {
          title: 'Visible pipeline stages',
          description: 'Track lead and deal movement across each stage without an overly complex CRM setup.',
          icon: 'lucide:kanban-square',
        },
        {
          title: 'Logged team activity',
          description: 'Important follow-up history and sales activity stay clearer for daily review.',
          icon: 'lucide:history',
        },
        {
          title: 'Multi-workspace structure',
          description: 'Separate pipelines across brands, business units, or teams without moving to another system.',
          icon: 'lucide:layers-3',
        },
        {
          title: 'Faster reporting',
          description: 'Managers and owners can read team progress and bottlenecks without manual spreadsheets.',
          icon: 'lucide:line-chart',
        },
      ],
      audience: {
        label: 'Best Fit',
        title: 'LeadKu is most relevant for teams like these',
        subtitle:
          'A good fit for service businesses, agencies, and internal sales teams that want a practical CRM before jumping into heavier tools.',
        items: [
          {
            icon: 'lucide:users',
            title: 'Small to mid sales teams',
            description: 'Helps coordinate leads, follow-up, and deal progress so opportunities do not get lost.',
          },
          {
            icon: 'lucide:briefcase',
            title: 'Agencies and service businesses',
            description: 'Pipelines stay easier to separate by service line, unit, or brand.',
          },
          {
            icon: 'lucide:user-round-check',
            title: 'Founders still leading sales',
            description: 'Gives faster visibility into team activity without a heavy CRM dashboard.',
          },
        ],
      },
      workflow: {
        label: 'How It Works',
        title: 'Cleaner lead management from first touch to closing',
        items: [
          {
            title: 'Route leads to the right workspace',
            description: 'Separate leads and pipelines by brand, division, or team ownership.',
          },
          {
            title: 'Monitor team follow-up',
            description: 'Sales activity is easier to read, so team leads know what is moving and what is stuck.',
          },
          {
            title: 'Review performance faster',
            description: 'Owners or sales managers can read progress and bottlenecks without manual spreadsheet cleanup.',
          },
        ],
      },
      cta: {
        title: 'Need a cleaner CRM without the weight?',
        subtitle: 'Show us your current sales workflow and we will help assess whether LeadKu is enough for your team.',
        button: 'Discuss LeadKu',
      },
    },
    venture: {
      title: 'Venture Partnership',
      description:
        'Accelerate digital business execution with a revenue-aligned partnership model that reduces upfront technology burden.',
      kicker: 'Venture Partnership',
      hero: {
        title:
          'Launch digital products with a <span class="bg-gradient-to-r from-emerald-200 via-emerald-400 to-teal-400 bg-clip-text text-transparent">transparent revenue-sharing</span> model.',
        subtitle:
          'Designed for founders or operators who understand their market but want to reduce the weight of initial technology investment.',
        ctaPrimary: 'Apply for Partnership',
        ctaSecondary: 'Quick Discussion',
        chips: ['Zero upfront option', 'Shared execution model', 'Growth-aligned incentives'],
      },
      relevance: {
        title: 'Why this model matters now',
        subtitle:
          'Many businesses fail to scale not because demand is missing, but because the upfront cost of building product infrastructure is too heavy.',
        buildSelf: {
          label: 'Build internally',
          price: 'Rp 150m+',
          desc: 'Higher upfront cost, technical team dependency, and ongoing maintenance can pressure cashflow.',
        },
        venture: {
          label: 'Venture partnership',
          price: 'Starting from Rp 0',
          desc: 'You stay focused on growth while we handle product build and ongoing system improvement.',
        },
      },
      steps: {
        kicker: 'Execution Flow',
        title: 'A structured partnership flow from the start',
        items: [
          { title: 'Business discovery', description: 'Discuss user problems, product positioning, and the most realistic monetization path.' },
          { title: 'Feasibility review', description: 'Review market potential, unit economics, and the operational readiness of your team.' },
          { title: 'Deal structure', description: 'Define revenue share, delivery scope, and execution milestones in a transparent model.' },
          { title: 'Build and scale', description: 'Execute the product, validate the market, then improve the funnel based on traction and data.' },
        ],
      },
      benefits: {
        kicker: 'Strategic Benefits',
        title: 'A model that keeps both sides focused on outcomes',
        subtitle: 'Incentives are aligned to growth and monetization, not just project delivery.',
        items: [
          { icon: 'lucide:wallet', title: 'Lower upfront risk', description: 'Reduce initial cashflow pressure without compromising execution quality.' },
          { icon: 'lucide:gauge', title: 'Faster go-to-market', description: 'Move faster because the technology stack and delivery workflow do not start from zero.' },
          { icon: 'lucide:refresh-ccw', title: 'Continuous iteration', description: 'The product keeps improving based on market feedback and conversion insight.' },
          { icon: 'lucide:line-chart', title: 'Aligned incentives', description: 'As the business grows, both parties benefit from the upside.' },
        ],
      },
      partnerFit: {
        label: 'Partner fit checklist',
        title: 'Who usually succeeds in this model',
        requirements: [
          'A clear user problem and target market',
          'A team ready to run operations and user acquisition',
          'Commitment to medium-to-long-term collaboration',
          'Growth mindset backed by data and execution discipline',
        ],
        targetLabel: 'Ideal target',
        targetDesc: 'Business potential with meaningful monthly revenue or a validated path toward repeatable growth.',
      },
      faqs: {
        kicker: 'FAQ',
        title: 'Questions before starting a venture model',
        items: [
          { question: 'Can every business use this model?', answer: 'No. We stay selective so the partnership remains healthy and sustainable for both sides.' },
          { question: 'What does zero upfront mean?', answer: 'It means the initial structure can be adjusted so the technology burden does not fully land on the partner at the beginning.' },
          { question: 'How is revenue sharing defined?', answer: 'The scheme is discussed case by case based on business model, delivery scope, and operational readiness.' },
          { question: 'Do I still control the business direction?', answer: 'Yes. Business decisions remain collaborative, with clear roles between market execution and technology delivery.' },
        ],
      },
      cta: {
        title: 'Ready to explore a venture partnership?',
        subtitle: 'Tell us your market context, current traction, and execution target. We will assess whether the model fits.',
        ctaPrimary: 'Apply for Partnership',
        ctaSecondary: 'Quick Discussion',
      },
    },
  },
  contact: {
    title: 'Contact CoreAsia - Free Consultation for Web Development & Apps',
    description:
      'Contact CoreAsia for free consultation on web development, custom web applications, website monitoring, and enterprise digital solutions.',
    kicker: 'Contact Us',
    hero: {
      title: 'Planning a website <span class="ca-gradient-text">or application?</span>',
      subtitle:
        'Tell us what work you want to simplify. We can help define the first step and scope.',
      ctaPrimary: 'Discuss your project',
      ctaSecondary: 'Chat via WhatsApp',
    },
    channels: {
      quickResponse: 'Fast response',
      title: 'Choose your preferred channel',
      subtitle: 'For the fastest response, use WhatsApp during business hours.',
      businessHours: 'Monday - Friday, 09.00 - 17.00 WIB',
    },
    form: {
      title: 'Send a Short Brief',
      subtitle: 'Tell us briefly what you need. Your brief is saved first, then you can continue on WhatsApp for a faster reply.',
      fields: {
        name: 'Full name',
        email: 'Email',
        phone: 'WhatsApp number',
        subject: 'Subject',
        budgetRange: 'Estimated Budget (optional)',
        message: 'Message',
        consent: 'I agree that this data may be used for consultation follow-up.',
      },
      budgetRanges: {
        under_5jt: 'Under Rp5 million',
        '5_10jt': 'Rp5 million to Rp10 million',
        '10_25jt': 'Rp10 million to Rp25 million',
        '25_50jt': 'Rp25 million to Rp50 million',
        above_50jt: 'Above Rp50 million',
        not_set: 'Discuss first',
      },
      subjects: {
        improve: 'Improve a Website or Application',
        website: 'Website Development',
        webapp: 'Web Application Development',
        k3: 'Safety Reporting System',
        klinik: 'Clinic Information System',
        operasional: 'Transaction Management System',
        lms: 'CoreAsia LMS',
        pantau: 'Pantau by CoreAsia',
        leadku: 'LeadKu by CoreAsia',
        pricing: 'Pricing Information',
        venture: 'Venture Partnership',
        enterprise: 'Custom Enterprise Solution',
        support: 'Technical Support',
      },
      placeholders: {
        name: 'Your name',
        email: 'name@email.com',
        subject: 'Choose a subject',
        budgetRange: 'Choose a budget range',
        message: 'Tell us your main requirement',
      },
      messages: {
        whatsappTemplate:
          'Hello CoreAsia, I would like to discuss: {subject}.\n\nName: {name}\nEmail: {email}\nWhatsApp: {phone}\n\nRequirement:\n{message}',
      },
      submit: 'Send Brief',
      submitting: 'Processing...',
      success: 'Your brief has been saved. WhatsApp is ready so you can continue the conversation.',
      successTitle: 'Your brief is on its way',
      successBody: 'We have received your brief and it is queued for the team. We reply during working hours, Monday to Friday, 09.00 to 17.00 WIB. If you need a faster answer, continue on WhatsApp.',
      sendAnother: 'Send another brief',
      error: 'Your brief was not saved because of a connection or server problem. Your data has not been sent. Please try again or continue via WhatsApp.',
      whatsappContinue: 'Continue the conversation on WhatsApp',
      whatsappFallback: 'Continue via WhatsApp',
      validation: {
        nameRequired: 'Name is required',
        emailRequired: 'Email is required',
        emailInvalid: 'Invalid email format',
        subjectRequired: 'Please choose a subject',
        messageRequired: 'Message is required',
        consentRequired: 'Consent is required before sending the brief.',
      },
    },
    assets: {
      subtitle: 'Integrated asset kit for logo usage, favicons, and social sharing',
    },
    whatToPrepare: {
      items: [
        'Your business target for the next 6-12 months',
        'Target users and expected volume',
        'Budget and timeline constraints',
      ],
    },
    schema: {
      name: 'Contact CoreAsia',
      description: 'CoreAsia contact page for product, pricing, venture, and enterprise consultation.',
    },
  },
  services: {
    jasaPembuatanWebsite: {
      title: 'Professional Web Development Jakarta',
      description: 'Website development for businesses in Jakarta and across Indonesia. Landing page from Rp 3 million, company profile, e-commerce, and custom web app.',
      kicker: 'Web Development',
      hero: {
        title: 'Website development for <span class="ca-gradient-text">businesses in Indonesia</span>',
        subtitle: 'CoreAsia builds websites in Indonesia, from company profiles to custom web applications. Fast to load and prepared for search engine indexing.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'View Portfolio',
        ctaTertiary: 'See Cost Estimates',
      },
      whyUs: {
        title: 'Why Choose CoreAsia for Your Web Development?',
        subtitle: 'More than affordable website development. We stay on as your technology partner, from planning to post-launch support, across Indonesia.',
        items: [
          { icon: 'lucide:palette', title: 'Custom & Responsive Design', description: 'Every website is designed specifically for your brand and business needs, then tested on common desktop, tablet, and phone screen sizes.' },
          { icon: 'lucide:zap', title: 'Page Speed', description: 'Modern rendering, compressed images, and minified assets so pages open quickly.' },
          { icon: 'lucide:search', title: 'SEO Basics Included', description: 'Code structure, meta tags, sitemap, and page speed are set up so search engines can crawl and index your pages.' },
          { icon: 'lucide:shield-check', title: 'Security & Maintenance', description: 'SSL, scheduled backups, and security monitoring to reduce risk and keep your website stable.' },
          { icon: 'lucide:settings', title: 'Modern Technology', description: 'We use Nuxt.js, Vue, Go, and PostgreSQL, a stack that stays maintainable as your traffic and features grow.' },
          { icon: 'lucide:headphones', title: 'Ongoing Support', description: 'Our technical team is ready to help after launch. You won\'t be left alone after handover.' },
        ],
      },
      serviceTypes: {
        title: 'Types of Websites We Build',
        subtitle: 'The kinds of website and web application work we take on.',
        items: [
          { icon: 'lucide:building-2', title: 'Company Profile Website', description: 'Showcase your company professionally. A common fit for SMEs, startups, and corporations building their digital presence.', keywords: 'company profile website development' },
          { icon: 'lucide:shopping-cart', title: 'Online Store & E-Commerce', description: 'E-commerce website with payment system, product management, and shipping integration, handed over ready for your first product upload.', keywords: 'e-commerce website development' },
          { icon: 'lucide:rocket', title: 'Landing Page & Promotions', description: 'Dedicated pages for marketing campaigns, product launches, or business promotions, built around one clear call to action.', keywords: 'landing page development' },
          { icon: 'lucide:layout-dashboard', title: 'Custom Web Application', description: 'Web apps tailored to your specific business needs, such as dashboards, management systems, and internal portals.', keywords: 'custom web app development' },
        ],
      },
      serviceAreas: {
        title: 'Serving All of Indonesia',
        subtitle: 'Our team works remotely and serves clients from various cities across Indonesia.',
        cities: ['Jakarta', 'Surabaya', 'Bandung', 'Tangerang', 'Bekasi', 'Makassar', 'Semarang', 'Yogyakarta', 'Medan', 'Bali'],
        description: 'No location restrictions, because consultation and development are done online. You can work with our team from anywhere in Indonesia.',
      },
      pricing: {
        title: 'Website Development Cost Estimates',
        subtitle: 'Web development costs vary by type, features, and complexity. Here is a general overview:',
        items: [
          { type: 'Landing Page', range: 'From Rp 3,000,000', lowPrice: '3000000', description: 'Single-page promotion, responsive, SEO-ready.' },
          { type: 'Company Profile', range: 'From Rp 5,000,000', lowPrice: '5000000', description: '3-7 pages, custom design, basic content management.' },
          { type: 'Online Store', range: 'From Rp 10,000,000', lowPrice: '10000000', description: 'Product catalog, cart, payment, shipping integration.' },
          { type: 'Custom Web App', range: 'From Rp 25,000,000', lowPrice: '25000000', description: 'Dashboard, management system, custom features as needed.' },
        ],
        note: 'Prices above are estimates. Contact us for a quote tailored to your specific needs.',
      },
      process: {
        title: 'Our Development Process',
        subtitle: 'Transparent and structured web development workflow.',
        items: [
          { step: '01', title: 'Consultation & Brief', description: 'Discuss your needs, target audience, and website goals.' },
          { step: '02', title: 'Design & Wireframe', description: 'Create visual concepts and page structure before development.' },
          { step: '03', title: 'Development', description: 'Coding with modern tech, responsive, and SEO-optimized.' },
          { step: '04', title: 'Testing & Launch', description: 'Tested on common screen sizes and browsers, then deployed.' },
        ],
      },
      faq: {
        title: 'FAQ about Web Development Services',
        items: [
          { question: 'How long does it take to build a website?', answer: 'Depending on complexity, typically 2-6 weeks for company profile websites, and 4-12 weeks for custom web apps.' },
          { question: 'How much does a company profile website cost?', answer: 'Company profile web development starts from Rp 5 million, depending on the number of pages, features, and design complexity. Contact us for a tailored quote.' },
          { question: 'Does CoreAsia serve clients outside Jakarta?', answer: 'Yes, we serve clients across Indonesia, including Jakarta, Surabaya, Bandung, Tangerang, Bekasi, and Makassar. Everything is done online.' },
          { question: 'Can I request design revisions?', answer: 'Yes. Each package includes a set number of design revision rounds, and that number is agreed in writing before work starts.' },
          { question: 'Does it include hosting and domain?', answer: 'We help set up hosting and domain. Hosting and domain costs are separate and customizable.' },
          { question: 'Is the website mobile-friendly?', answer: 'Yes, all websites we build are responsive and tested on desktop, tablet, and smartphone screen sizes before handover.' },
          { question: 'Are there affordable web development packages for SMEs?', answer: 'We offer landing page packages starting from Rp 3 million, a common fit for SMEs and small businesses. Responsive and SEO-ready.' },
          { question: 'What about maintenance after launch?', answer: 'We provide monthly maintenance packages covering updates, backups, and technical support.' },
        ],
      },
      cta: {
        title: 'Ready for a professional website?',
        subtitle: 'Discuss your web development needs with the CoreAsia team. Free, no commitment.',
        button: 'Contact Us Now',
      },
      relatedProduct: {
        kicker: 'Related Product',
        title: 'Build by CoreAsia',
        description: 'Our website and custom web application delivery service. See the process, the stack, and how we work.',
        ctaPrimary: 'Explore Build',
        ctaSecondary: 'Custom Web App Service',
      },
      schema: {
        serviceName: 'Professional Web Development Services',
        offerCatalogName: 'Web Development Packages',
      },
    },
    webMonitoringDashboard: {
      title: 'Website Monitoring Dashboard - Track GA4, GSC & SEO Indonesia',
      description: 'Complete website monitoring dashboard combining Google Analytics 4, Search Console, keyword ranking, SEO audit, and automated PDF reports. Free for 1 website.',
      kicker: 'Web Monitoring',
      hero: {
        title: 'All your website data in <span class="ca-gradient-text">one dashboard</span>',
        subtitle: 'Stop opening multiple tabs. Monitor GA4, Search Console, leads, and SEO performance from one easy-to-understand place.',
        ctaPrimary: 'Try Pantau Free',
        ctaSecondary: 'Explore Features',
      },
      features: {
        title: 'Complete Website Monitoring Features',
        items: [
          { icon: 'lucide:bar-chart-3', title: 'Google Analytics 4 Integration', description: 'Traffic data, user behavior, and conversions from GA4 displayed in easy-to-read visualizations.' },
          { icon: 'lucide:search', title: 'Google Search Console', description: 'Monitor keyword rankings, impressions, clicks, and indexing status directly from the dashboard.' },
          { icon: 'lucide:users', title: 'Leads Management', description: 'Track leads from your website forms. Receive notifications and manage pipeline in one place.' },
          { icon: 'lucide:file-text', title: 'Automated PDF Reports', description: 'Generate website performance reports automatically and on schedule. Perfect for client or management reporting.' },
          { icon: 'lucide:brain', title: 'AI Performance Assistant', description: 'Get insights and recommendations from AI based on your website performance data.' },
          { icon: 'lucide:webhook', title: 'Webhooks & Notifications', description: 'Receive real-time notifications for new leads, traffic anomalies, or ranking changes.' },
        ],
      },
      audience: {
        title: 'Who Is It For?',
        items: [
          { icon: 'lucide:briefcase', title: 'Business Owners', description: 'Monitor your business website performance without needing to understand complex analytics tools.' },
          { icon: 'lucide:palette', title: 'Freelancers & Agencies', description: 'Manage website monitoring for multiple clients from one dashboard. Automated reports save time.' },
          { icon: 'lucide:megaphone', title: 'Marketing Teams', description: 'See campaign impact on traffic and leads. Integrated data for better decision making.' },
        ],
      },
      faq: {
        title: 'FAQ Web Monitoring Dashboard',
        items: [
          { question: 'Do I need to install software?', answer: 'No. Pantau is a web-based SaaS, just log in from your browser to access your dashboard.' },
          { question: 'How many websites can I monitor?', answer: 'Depends on the plan. Starter supports 1 website, Professional up to 5, and Enterprise unlimited.' },
          { question: 'Is my data safe?', answer: 'Yes. Data is processed with encrypted connections and stored on secure servers. We do not share your data with third parties.' },
          { question: 'How do I connect GA4?', answer: 'Simply authenticate your Google account from the Pantau dashboard. Setup takes just a few minutes.' },
        ],
      },
      cta: {
        title: 'Start monitoring your website',
        subtitle: 'Try Pantau for free and see all your website data in one dashboard.',
        button: 'Start Free Now',
      },
    },
    jasaPembuatanAplikasiWeb: {
      title: 'Custom Web App Development',
      description: 'Custom web application development in Indonesia by CoreAsia. CRM, LMS, ERP, dashboards, and internal systems for businesses and enterprises.',
      kicker: 'Web Apps & Internal Systems',
      hero: {
        title: 'Custom web apps and <span class="ca-gradient-text">internal systems</span> built around how your team works',
        subtitle: 'Stop forcing your team to adapt to generic software. We build custom web applications and internal systems for daily operations, CRM, dashboards, and cross-team reporting.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'View Portfolio',
        ctaTertiary: 'See Cost Estimates',
      },
      capabilities: {
        title: 'What Can We Build?',
        items: [
          { icon: 'lucide:layout-dashboard', title: 'Dashboards & Analytics', description: 'Custom business dashboards with real-time data visualization for decision making.' },
          { icon: 'lucide:users', title: 'CRM & Lead Management', description: 'CRM systems tailored to your business pipeline and workflow.' },
          { icon: 'lucide:graduation-cap', title: 'LMS & E-Learning', description: 'Online learning platforms with certification, exams, and progress tracking.' },
          { icon: 'lucide:file-stack', title: 'ERP & Internal Systems', description: 'Internal systems for daily operations covering inventory, approvals, billing, and consolidated reporting.' },
          { icon: 'lucide:plug', title: 'API & Integration', description: 'Integration with existing systems, payment gateways, and third-party services.' },
          { icon: 'lucide:smartphone', title: 'Progressive Web App', description: 'Web applications that can be installed and work like native apps on mobile.' },
        ],
      },
      pricing: {
        title: 'Phased Cost Estimates',
        subtitle: 'Custom web apps and internal systems start from the core module so your team can put it to work early without waiting for every feature.',
        items: [
          {
            tier: 'MVP / Core Module',
            range: 'From Rp 25 million',
            lowPrice: '25000000',
            duration: 'Est. 4-6 weeks',
            description: 'One primary module, core workflow, basic role access, and summary reporting for operational validation.',
          },
          {
            tier: 'Multi-Role System & Dashboard',
            range: 'From Rp 45 million',
            lowPrice: '45000000',
            duration: 'Est. 6-10 weeks',
            description: 'Multi-level team permissions, monitoring dashboards, document exports, and third-party integrations.',
          },
          {
            tier: 'Custom Architecture',
            range: 'Scoped to requirements',
            lowPrice: '',
            duration: 'Phased schedule',
            description: 'Large internal systems, multi-branch or multi-tenant setups, legacy data migration, and custom ERP or API integrations.',
          },
        ],
        note: 'Net pricing with official PT Inti Asia Teknologi invoice. Fixed costs and milestone schedules are agreed in writing before work starts.',
        portfolioCta: 'See Case Studies in Portfolio',
      },
      process: {
        title: '4-Stage Delivery Workflow',
        subtitle: 'Each stage ends with a written deliverable you can review with your team before moving forward.',
        items: [
          {
            step: '01',
            title: 'Workflow & Scope Mapping',
            description: 'Review current team workflows, user roles, core module priorities, and clear scope and budget boundaries.',
          },
          {
            step: '02',
            title: 'Screen Design & Data Contract',
            description: 'Define primary screens, user click paths, data models, and API contracts before engineering begins.',
          },
          {
            step: '03',
            title: 'Milestone-Based Build',
            description: 'Development runs in weekly milestones with staging links so you can inspect working progress continuously.',
          },
          {
            step: '04',
            title: 'Acceptance Testing & Handover',
            description: 'Joint testing with your team, production launch, source code handover, and post-launch warranty support.',
          },
        ],
      },
      serviceAreas: {
        title: 'Building Internal Systems Across Indonesia',
        subtitle: 'Our team is based in Jakarta and delivers custom web apps and internal systems remotely for companies across Indonesia.',
        cities: ['Jakarta', 'Surabaya', 'Bandung', 'Tangerang', 'Bekasi', 'Makassar', 'Semarang', 'Yogyakarta', 'Medan', 'Bali'],
        description: 'Discovery workshops, design reviews, and acceptance testing run smoothly online or on-site across Greater Jakarta.',
      },
      techStack: {
        title: 'Technologies We Use',
        items: ['Vue.js and Nuxt', 'Go (Golang)', 'PostgreSQL', 'Docker', 'Tailwind CSS', 'REST API', 'MinIO or S3', 'Redis'],
      },
      faq: {
        title: 'FAQ about Web Application Development',
        items: [
          { question: 'How much does web app development cost?', answer: 'Starting estimates are from Rp 25 million for an MVP or core module and from Rp 45 million for a multi-role system with dashboards. Fixed quotes follow consultation and scope mapping.' },
          { question: 'Can it be developed in phases?', answer: 'Yes, we support the MVP (Minimum Viable Product) approach. Launch core features first, then iterate based on feedback.' },
          { question: 'What about the source code?', answer: 'Source code becomes fully yours after project completion and full payment.' },
          { question: 'Is there a warranty?', answer: 'Yes, we provide a bug-fix warranty after launch. The warranty period is set per project scope and written in the agreement.' },
        ],
      },
      cta: {
        title: 'Have a web app idea?',
        subtitle: 'Tell us your needs, we help from concept to deployment.',
        button: 'Discuss Now',
      },
    },
    sistemPelaporanK3: {
      title: 'Occupational Safety Reporting and Documentation System',
      description: 'Incident records, safety committee minutes, and inspection evidence kept in one place and ready to become the periodic report for the labour office, built around the format you already use.',
      kicker: 'Safety Documentation System',
      hero: {
        title: 'Stop rebuilding the safety report <span class="ca-gradient-text">from scratch every period</span>',
        subtitle: 'Incidents live in a chat group, minutes live in a word processor file, inspection photos live on an officer phone. We move all of it into one place whose output is already shaped like the report.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'View Portfolio',
        ctaTertiary: 'Read the Legal Basis',
      },
      problems: {
        title: 'What usually happens as the reporting deadline approaches',
        subtitle: 'If you recognise three of these six, the problem is not how careful your people are.',
        items: [
          { icon: 'lucide:message-square-warning', title: 'Incidents reported in a chat group', description: 'An incident is reported in chat, then buried under the other messages of the same day. Months later the date and sequence have to be guessed.' },
          { icon: 'lucide:folder-search', title: 'Minutes scattered across folders', description: 'Every secretary saves files under a personal naming habit. Finding the minutes of one particular month becomes half a day of work.' },
          { icon: 'lucide:image-off', title: 'Inspection photos stop on the officer phone', description: 'Visual evidence exists, but it is not attached to the finding. When the report is written, nobody can tell which photo belongs to which item.' },
          { icon: 'lucide:file-spreadsheet', title: 'The recap is rebuilt every period', description: 'The recap file is copied from the previous period and edited. Old mistakes are copied along and only surface during an inspection.' },
          { icon: 'lucide:user-x', title: 'The secretary changes and the archive leaves too', description: 'Document history is attached to a person, not to the company. The next officer starts from zero.' },
          { icon: 'lucide:map-pin-off', title: 'The same report is rebuilt for every provincial office', description: 'There is a single format, set out in the Annex to Permenaker 13 of 2025, but it goes to the provincial manpower office of each site. A company with many sites assembles that report over and over from the same underlying data.' },
        ],
      },
      outcomes: {
        title: 'What changes once it is sorted out',
        subtitle: 'Not more administrative work. Recording moves to a place whose output is already the report.',
        items: [
          { icon: 'lucide:clipboard-check', title: 'The report is reviewed, not assembled', description: 'Data goes in once when the event is recorded. The reporting period becomes a date range and a review.' },
          { icon: 'lucide:smartphone', title: 'Findings are recorded on site', description: 'Officers log findings and attach photos from a phone while the inspection is running, instead of retyping them back at the office.' },
          { icon: 'lucide:history', title: 'History survives a change of people', description: 'Minutes, attendance, and follow-ups belong to the company. The next officer opens the same archive.' },
          { icon: 'lucide:list-checks', title: 'Follow-ups have an owner and a due date', description: 'An inspection finding does not end as a note. Every item has an owner and a visible status.' },
          { icon: 'lucide:download', title: 'Output follows the official format', description: 'Exports are shaped to the Annex of Permenaker 13 of 2025 and can be split per work site, so each provincial office receives the report for its own site.' },
          { icon: 'lucide:shield-check', title: 'Ready for inspection without a scramble', description: 'When an inspection arrives, supporting documents are complete and dated, not collected the night before.' },
        ],
      },
      scope: {
        title: 'Scope of work',
        subtitle: 'Delivered in stages. The most used part is built first so it can be in service before the whole system is finished.',
        items: [
          { icon: 'lucide:file-plus', title: 'Incident and near-miss records', description: 'Incident forms covering sequence, location, people involved, actions taken, and evidence attachments.' },
          { icon: 'lucide:users', title: 'Safety committee meetings and membership', description: 'Meeting schedules, attendance, minutes, and decisions that can be traced per period.' },
          { icon: 'lucide:clipboard-list', title: 'Inspections and findings', description: 'Inspection checklists you can compose yourself, findings, photos, and follow-ups with named owners.' },
          { icon: 'lucide:file-output', title: 'Recap and report export', description: 'Per-period recaps and export files shaped to the Annex of Permenaker 13 of 2025, split per work site where that is needed.' },
          { icon: 'lucide:graduation-cap', title: 'Trainee files and certificates', description: 'For safety training providers: participant registration, document completeness, certificate issuance and delivery.' },
          { icon: 'lucide:key-round', title: 'Roles and access rights', description: 'Separate access for committee officers, field staff, and management, including companies with several sites.' },
        ],
      },
      regulation: {
        title: 'The regulations we rely on',
        subtitle: 'Every claim below can be checked against the official document. We do not quote third-party summaries.',
        items: [
          {
            title: 'Obligation to form a safety committee',
            body: 'Article 3 paragraph (2) of Minister of Manpower Regulation Number 13 of 2025 requires a safety committee at any workplace or company employing at least 100 workers, or carrying a high risk level. The parent basis is Article 10 of Law Number 1 of 1970 on Occupational Safety.',
            sourceLabel: 'Permenaker 13 of 2025 at JDIH Kemnaker',
            sourceUrl: 'https://jdih.kemnaker.go.id/peraturan/detail/2788/peraturan-menteri-ketenagakerjaan-nomor-13-tahun-2025',
            sourceLabel2: 'Law Number 1 of 1970 at JDIH BPK',
            sourceUrl2: 'https://peraturan.bpk.go.id/Details/47614/uu-no-1-tahun-1970',
          },
          {
            title: 'Periodic reporting, submitted electronically',
            body: 'Article 11 paragraph (1) requires the committee chair to submit activity reports once every six months, or at any time when required. Paragraph (2) states the report is submitted electronically through an information system managed by the Ministry of Manpower, and paragraph (3) allows manual submission while that system is not yet available.',
            sourceLabel: 'Permenaker 13 of 2025 at JDIH Kemnaker',
            sourceUrl: 'https://jdih.kemnaker.go.id/peraturan/detail/2788/peraturan-menteri-ketenagakerjaan-nomor-13-tahun-2025',
          },
          {
            title: 'The 19 November 2026 deadline',
            body: 'Article 15 states the reporting information system must be established within one year of promulgation. The regulation was promulgated on 19 November 2025, so the deadline falls on 19 November 2026. Companies whose records are still scattered will struggle to fill in whatever shape that system takes.',
            sourceLabel: 'Permenaker 13 of 2025 at JDIH BPK',
            sourceUrl: 'https://peraturan.bpk.go.id/Details/342991/permenaker-no-13-tahun-2025',
          },
          {
            title: 'Website-based self inspection',
            body: 'Article 49 paragraph (1) of Minister of Manpower Regulation Number 11 of 2026 states that supervision system development may be carried out through website-based self inspection of labour norms by the company, with the result verified by a labour inspector. The regulation uses may, not must, and the trigger sits with the inspector.',
            sourceLabel: 'Permenaker 11 of 2026 at JDIH Kemnaker',
            sourceUrl: 'https://jdih.kemnaker.go.id/peraturan/detail/3070/peraturan-menteri-ketenagakerjaan-nomor-11-tahun-2026',
          },
        ],
        disclaimer: 'Two things we deliberately do not use as an argument. First, PER.04/MEN/1987, still widely quoted as the basis for safety committees, was revoked and declared no longer in force by Article 16 of Permenaker 13 of 2025. Second, the National Safety Month is an activity guideline, not a digitisation obligation, so we do not use it as a reason to buy anything.',
      },
      pricing: {
        title: 'Cost and duration range',
        subtitle: 'The exact figure follows a locked scope. What we can state now is the entry point and what moves your position inside the range.',
        headline: 'Web-based internal system',
        range: 'From Rp 25 million',
        lowPrice: '25000000',
        duration: 'Delivery in 4 to 12 weeks',
        note: 'The entry point and duration above follow the Web App Custom package already published on our website development page. The upper bound depends on the final scope and is written into the proposal before work begins.',
        noteLinkLabel: 'Check the Web App Custom package on our website development page',
        noteLinkTo: '/layanan/jasa-pembuatan-website#paket-harga',
        factorsTitle: 'What decides your position inside the range',
        factors: [
          { icon: 'lucide:building', title: 'Number of work sites', description: 'One site is not the same as six, because each site has its own report and its own destination office, so the data has to stay separate from the moment it is recorded.' },
          { icon: 'lucide:users-round', title: 'Number of roles and users', description: 'The more access distinctions there are, the more has to be tested before the system goes into use.' },
          { icon: 'lucide:file-input', title: 'Condition of existing data', description: 'An archive already tidy in a spreadsheet is cheaper to move than a mix of paper and photos.' },
          { icon: 'lucide:plug', title: 'Connections to other systems', description: 'Pulling employee data from an existing HR system adds work compared with manual entry.' },
          { icon: 'lucide:smartphone', title: 'Field usage', description: 'Filling forms from a phone during an inspection needs different handling from filling them at a desk.' },
          { icon: 'lucide:file-check-2', title: 'Required output formats', description: 'One export format is not the same as several formats that must be maintained side by side.' },
        ],
      },
      caseStudy: {
        kicker: 'Case Study',
        title: 'Training management system for a safety training provider',
        sector: 'A client outside CoreAsia, running in production',
        description: 'Registrations from the public site land straight in the back office under their own registration code, participant documents stay attached to that registration, and every status change is stored together with the person who made it. Training schedules, site content, and the access rights of each role are managed from the same place.',
        points: [
          'Registrations from the public site reach the back office without retyping',
          'Participant documents stay attached to their registration',
          'Registration status changes are recorded with the person who made them',
          'Roles and access rights are configured by the provider itself',
        ],
        note: 'Two things you should know up front. What we name here is the sector, not the institution. And we have never built the safety committee reporting system itself for a client, so what is proven here is participant handling, document completeness, and the change trail.',
        ctaLabel: 'See the full portfolio',
      },
      related: {
        title: 'Other pages you may need',
        subtitle: 'If your problem turns out not to be safety documentation, these three are closer.',
        items: [
          { icon: 'lucide:receipt', title: 'Transaction and operations system', description: 'For messy orders and invoicing rather than compliance documentation.', to: '/layanan/sistem-manajemen-transaksi' },
          { icon: 'lucide:stethoscope', title: 'Clinic and medical record system', description: 'For healthcare facilities whose system exists but is not connected yet.', to: '/layanan/sistem-informasi-klinik' },
          { icon: 'lucide:layout-dashboard', title: 'Web application development', description: 'The general page for internal systems outside these three categories.', to: '/layanan/jasa-pembuatan-aplikasi-web' },
        ],
      },
      faq: {
        title: 'Questions that come up often',
        items: [
          { question: 'How often must safety committee activity reports be submitted?', answer: 'Article 11 paragraph (1) of Permenaker 13 of 2025 states reporting is submitted once every six months, or at any time when required. If you have been reporting quarterly, that likely follows an older habit or a local office request. We build the system so it can serve both.' },
          { question: 'We have fewer than 100 employees, is a safety committee still required?', answer: 'Article 3 paragraph (2) sets two alternative criteria: employing at least 100 workers, or carrying a high risk level. Paragraph (3) states the high risk determination follows business licensing regulations. Headcount is therefore not the only factor.' },
          { question: 'We already use spreadsheets, do we need a system?', answer: 'If one person holds the file and it rarely changes, a spreadsheet is still enough and we will not tell you to replace something that works. Trouble usually starts when more than one person fills it in, when photo attachments are needed, and when the change history has to be traced.' },
          { question: 'Can old data be migrated?', answer: 'Yes, as long as it is still readable. Spreadsheet archives move faster. For paper and photos, decide first what genuinely needs to come across, because moving everything is rarely worth the cost.' },
          { question: 'Does CoreAsia supply certified safety officers?', answer: 'No. We build the system, we do not supply personnel or certification services. Article 5 paragraph (3) of Permenaker 13 of 2025 requires the committee secretary to be an appointed safety expert, and that sits outside our service.' },
          { question: 'Does the system submit to the labour office portal automatically?', answer: 'No, and we do not promise it. Article 11 paragraph (2) of Permenaker 13 of 2025 states the report is submitted through an information system managed by the Ministry of Manpower, and Article 15 gives until 19 November 2026 for that system to be established. Until that channel is open to outside systems, what we prepare is output shaped to the Annex of the regulation and ready for you to send to the destination provincial office.' },
          { question: 'How long until it can be used?', answer: 'The recording part usually goes live first, with recaps and exports following. The full delivery range follows the Web App Custom package on our website development page, that is 4 to 12 weeks depending on scope.' },
        ],
      },
      cta: {
        title: 'Show us the report you send today',
        subtitle: 'Send one example from the last period. From there we can name the scope and the figure instead of guessing.',
        button: 'Send Brief',
      },
      schema: {
        serviceName: 'Occupational Safety Documentation and Reporting System Development',
      },
    },
    sistemInformasiKlinik: {
      title: 'Clinic Information System and Medical Record Integration',
      description: 'The system exists but visit data is not arriving, or medical records are still on paper. We handle the integration, the data migration, and the modules your system does not have.',
      kicker: 'Healthcare Facility System',
      hero: {
        title: 'The system already exists, <span class="ca-gradient-text">the connection does not</span>',
        subtitle: 'We start from what you already have, then work on the part that genuinely does not run. Replacing the whole system is something we recommend only when there is no other way, and we say why.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'View Portfolio',
        ctaTertiary: 'Read the Legal Basis',
      },
      problems: {
        title: 'What usually happens at facilities that already have a system',
        subtitle: 'This page is written for those who already bought a system, not for those who have nothing yet.',
        items: [
          { icon: 'lucide:plug-zap', title: 'Visit data never reaches its destination', description: 'The screen says the submission succeeded, but the data does not appear on the receiving side. Nobody can show the original error message.' },
          { icon: 'lucide:files', title: 'Medical records are still on paper', description: 'Files pile up, searching an old patient history takes time, and a lost copy cannot be restored.' },
          { icon: 'lucide:keyboard', title: 'Staff enter the same data twice', description: 'Once in your own system, once again in the insurer portal. The mismatch surfaces when a claim is rejected.' },
          { icon: 'lucide:puzzle', title: 'The module you need does not exist', description: 'Your workflow has a step the off-the-shelf vendor never considered, and your request never reaches their queue.' },
          { icon: 'lucide:database-backup', title: 'Switching systems means losing history', description: 'The previous vendor offers no complete export, so moving feels like starting from zero.' },
          { icon: 'lucide:clock', title: 'Queues build up at peak hours', description: 'Registration, calling, and recording happen in different places, so the queue is longer than the medical cause explains.' },
        ],
      },
      outcomes: {
        title: 'What changes once it is sorted out',
        subtitle: 'Without replacing the whole system, unless there really is no other way, and we will say so plainly.',
        items: [
          { icon: 'lucide:link', title: 'Every submission can be traced', description: 'Each submission is logged, failures included, with the reason. Failed ones can be resent without retyping.' },
          { icon: 'lucide:scan-line', title: 'History from the old system comes across', description: 'Data from the previous system is migrated and reconciled before and after the move. For archives still on paper, the scanning is done by another party and we handle the indexing and the import.' },
          { icon: 'lucide:repeat-2', title: 'One entry serves several destinations', description: 'The same data is not retyped for claims and for reporting.' },
          { icon: 'lucide:blocks', title: 'Missing modules can be added', description: 'What is not available yet is built alongside the system you already use, not in place of it.' },
          { icon: 'lucide:file-check-2', title: 'Supporting documents ready for review', description: 'Records and reports are stored complete with timestamps, so nothing has to be gathered at the last minute.' },
          { icon: 'lucide:shield', title: 'Access limited by role', description: 'Patient data opens only to those entitled to it, and every access is logged.' },
        ],
      },
      scope: {
        title: 'Scope of work',
        subtitle: 'We do not start by building. We start by reading what already runs.',
        items: [
          { icon: 'lucide:git-compare', title: 'Review of the running system', description: 'What exists, what is worth keeping, and which part is genuinely broken.' },
          { icon: 'lucide:plug', title: 'Integration work', description: 'Connecting to the destination system, including failure handling, resubmission, and an audit trail.' },
          { icon: 'lucide:database', title: 'Data migration', description: 'Moving data from the old system, with reconciliation before and after. Scanning paper archives is not our work, but we can index and import the scans.' },
          { icon: 'lucide:layout-panel-left', title: 'Additional modules', description: 'What the current system lacks, built to match the workflow already in place.' },
          { icon: 'lucide:users', title: 'Queue and registration', description: 'Registration, queue numbers, and calling that connect to visit records.' },
          { icon: 'lucide:file-lock', title: 'Access rights and audit trail', description: 'Role separation plus a record of who opened what and when.' },
        ],
      },
      regulation: {
        title: 'The regulations we rely on',
        subtitle: 'Every quotation below can be checked against the official document.',
        items: [
          {
            title: 'Hospital recording and reporting obligation',
            body: 'Article 74 paragraph (1) of Minister of Health Regulation Number 6 of 2026 on Hospitals states that every hospital must record and report all hospital operational activities in a Health Information System integrated with the National Health Information System.',
            sourceLabel: 'Permenkes 6 of 2026 at JDIH Kemkes',
            sourceUrl: 'https://jdih.kemkes.go.id/storage/documents/pdfs/2026permenkes006.pdf',
          },
          {
            title: 'Transition period',
            body: 'Article 83 letter a gives hospitals up to 2 years from promulgation to comply with the regulation, due 12 June 2028. Letter b gives up to 4 years for a class D pratama hospital that already holds a business licence, due 12 June 2030. Note that letter a covers the whole regulation, not the information system alone.',
            sourceLabel: 'Permenkes 6 of 2026 at JDIH Kemkes',
            sourceUrl: 'https://jdih.kemkes.go.id/storage/documents/pdfs/2026permenkes006.pdf',
          },
          {
            title: 'Sanctions applied in stages',
            body: 'Article 79 paragraph (1) states a breach of Article 74 paragraph (1) draws a verbal warning, a written warning, an administrative fine, adjustment or revocation of accreditation status, and revocation of the hospital business licence. The order is graduated. A verbal warning is issued at most once and a written warning at most twice before the next stage.',
            sourceLabel: 'Permenkes 6 of 2026 at JDIH Kemkes',
            sourceUrl: 'https://jdih.kemkes.go.id/storage/documents/pdfs/2026permenkes006.pdf',
          },
          {
            title: 'Clinics are not the subject of this regulation',
            body: 'Permenkes 6 of 2026 governs hospitals. The phrase in Article 83 letter b is class D pratama hospital, not pratama clinic. If your facility is a clinic, the basis for the obligation is different and we will not quote this regulation as if it applied to you. We look for the right reference together before the scope is locked.',
            sourceLabel: 'Permenkes 6 of 2026 at JDIH Kemkes',
            sourceUrl: 'https://jdih.kemkes.go.id/storage/documents/pdfs/2026permenkes006.pdf',
          },
        ],
        disclaimer: 'We name the National Health Information System rather than any platform brand, because that is what the regulation says. We also make no claim to be a registered electronic medical record provider at the Ministry of Health. If your procurement requires a registered provider, tell us at the start so you do not spend time on an option that cannot qualify.',
      },
      pricing: {
        title: 'Cost and duration range',
        subtitle: 'Integration work is the hardest to size from outside. What we can state now is the entry point and what moves your position inside the range.',
        headline: 'Integration, migration, or additional modules',
        range: 'From Rp 25 million',
        lowPrice: '25000000',
        duration: 'Delivery in 4 to 12 weeks',
        note: 'The entry point and duration above follow the Web App Custom package already published on our website development page. The upper bound depends on the final scope and is written into the proposal before work begins.',
        noteLinkLabel: 'Check the Web App Custom package on our website development page',
        noteLinkTo: '/layanan/jasa-pembuatan-website#paket-harga',
        factorsTitle: 'What decides your position inside the range',
        factors: [
          { icon: 'lucide:file-search', title: 'Documentation of the existing system', description: 'A system with interface documentation is far faster to connect than one that has to be read from its behaviour.' },
          { icon: 'lucide:database', title: 'Volume and condition of the data', description: 'The number of medical records and how tidy they are decides how long migration and reconciliation take.' },
          { icon: 'lucide:handshake', title: 'Whether the previous vendor grants access', description: 'If the data export has to be requested from another party, their timeline decides the schedule, not ours.' },
          { icon: 'lucide:layers', title: 'Number of modules added', description: 'One standalone module is not the same as several that depend on each other.' },
          { icon: 'lucide:building-2', title: 'Number of service units', description: 'A single-site clinic is not the same as a hospital with many units and a different flow per unit.' },
          { icon: 'lucide:file-text', title: 'Reporting requirements', description: 'Several report formats maintained side by side add testing work.' },
        ],
      },
      caseStudy: {
        kicker: 'Before you read further',
        title: 'We have not built a healthcare facility system before',
        sector: 'Stated plainly',
        description: 'Our portfolio register holds no clinic or hospital project. Presenting a case study that never happened costs you more than it costs us, so this section carries the real work that sits closest to what this page is about.',
        points: [
          'Tenant data separation at the database schema level in our own product',
          'A document portal that opens without an account, with a snapshot frozen at issue time',
          'A delivery record for every call to a third-party service, including failures and their response codes',
        ],
        note: 'If your institution scores healthcare sector experience as a requirement, we are not the right fit, and you deserve to know that now.',
        ctaLabel: 'See the full portfolio',
      },
      related: {
        title: 'Other pages you may need',
        subtitle: 'If your need sits outside healthcare, these three are closer.',
        items: [
          { icon: 'lucide:hard-hat', title: 'Safety reporting and documentation system', description: 'For occupational safety reporting duties and safety training providers.', to: '/layanan/sistem-pelaporan-k3' },
          { icon: 'lucide:receipt', title: 'Transaction and operations system', description: 'For orders, invoicing, and stock figures that never reconcile.', to: '/layanan/sistem-manajemen-transaksi' },
          { icon: 'lucide:layout-dashboard', title: 'Web application development', description: 'The general page for internal systems outside these three categories.', to: '/layanan/jasa-pembuatan-aplikasi-web' },
        ],
      },
      faq: {
        title: 'Questions that come up often',
        items: [
          { question: 'We are registered but our data does not arrive, why?', answer: 'Three things we check first: the submission shape does not match what the receiver expects, the patient identifier is incomplete, and failures are never surfaced to staff so nobody knows to retry. All three can only be confirmed after reading the submission trail.' },
          { question: 'Does the current system have to be thrown away?', answer: 'Not always, and that is not a decision we make before seeing it. If daily recording is in use and causing no trouble, replacing everything only adds risk. Usually only the part that does not run needs work.' },
          { question: 'Does CoreAsia scan paper medical records?', answer: 'No. Scanning archives is not our work and we do not sell it. What we do is index and import the scans into the system, and set the rule on which source prevails while the paper archive and the new system run side by side. The order in which records move is decided by you and your clinical team.' },
          { question: 'How long does an integration take?', answer: 'It depends on the availability of interface documentation and how quickly the receiving side responds. The part we control is usually not the longest part. We give a time estimate after reading the submission trail you have today.' },
          { question: 'Is CoreAsia a registered electronic medical record provider?', answer: 'We make no claim to that status. If your procurement requires a registered provider, say so at the start so the scope and eligibility are clear before you spend time.' },
          { question: 'Does the new hospital regulation apply to clinics?', answer: 'No. Permenkes 6 of 2026 governs hospitals. Article 83 letter b names class D pratama hospitals, not pratama clinics. For clinics the basis has to be found separately, and we will not use this regulation as an argument.' },
          { question: 'How is patient data protected?', answer: 'Access is limited per role, every data access is logged, and data moves over encrypted channels. Additional rules that apply at your facility are followed and written into the agreement before work begins.' },
        ],
      },
      cta: {
        title: 'Send us one failed submission you hit',
        subtitle: 'An error screenshot or the submission log is enough for us to name the likely cause and the scope of work.',
        button: 'Send Brief',
      },
      schema: {
        serviceName: 'Healthcare Facility Information System Development and Integration',
      },
    },
    sistemManajemenTransaksi: {
      title: 'Transaction and Operations Management System',
      description: 'Orders arrive in chat, the recap lives in a spreadsheet, and the figure never matches the warehouse. We build a transaction system that follows how your team works.',
      kicker: 'Transaction System',
      hero: {
        title: 'Orders from chat become <span class="ca-gradient-text">records you can trust</span>',
        subtitle: 'Your team does not have to stop using a messaging app. What has to change is what happens after the order arrives.',
        ctaPrimary: 'Free Consultation',
        ctaSecondary: 'View Portfolio',
        ctaTertiary: 'See the Cost Range',
      },
      problems: {
        title: 'What usually happens at the end of the month',
        subtitle: 'This page is written for those who already tried an off-the-shelf app and then stopped using it.',
        items: [
          { icon: 'lucide:message-circle-off', title: 'Orders slip between other messages', description: 'Orders arrive mixed with questions and small talk. The one that got missed surfaces when the buyer chases it.' },
          { icon: 'lucide:file-spreadsheet', title: 'The daily recap is retyped from chat', description: 'Someone spends part of every day copying chat into a spreadsheet. Typos travel with it and nobody checks.' },
          { icon: 'lucide:scale', title: 'Sales figures do not match stock', description: 'Sales are recorded in one place, goods leaving in another. The gap appears at the physical count.' },
          { icon: 'lucide:receipt-text', title: 'Payment proof disappears in chat', description: 'A transfer receipt is sent and then buried. When the invoice is chased, nobody can show whether it was paid.' },
          { icon: 'lucide:copy', title: 'The team works twice', description: 'An app exists, yet the team keeps a private spreadsheet because the app does not follow how they work.' },
          { icon: 'lucide:file-clock', title: 'Nothing guards staged billing', description: 'The second and third instalment slip because nothing but human memory tracks them.' },
        ],
      },
      outcomes: {
        title: 'What changes once it is sorted out',
        subtitle: 'Without forcing customers onto a different channel and without replacing every system at once.',
        items: [
          { icon: 'lucide:inbox', title: 'Orders have one place to land', description: 'Wherever the order comes from, the record ends up in one place with a number, a status, and an owner.' },
          { icon: 'lucide:refresh-cw', title: 'Sales and stock move from one event', description: 'Goods leaving are recorded because the order changed status, not because someone remembered to log it.' },
          { icon: 'lucide:bell', title: 'Instalments and due dates remind themselves', description: 'What is not due yet, what is overdue, and what is paid are visible without searching.' },
          { icon: 'lucide:workflow', title: 'Internal approvals leave a trail', description: 'Who approved what and when is recorded, so nobody has to ask who made the call.' },
          { icon: 'lucide:eye', title: 'One number for everyone', description: 'No more two versions of the recap between sales and the warehouse.' },
          { icon: 'lucide:message-square', title: 'The messaging app can stay', description: 'The entry point is not forced to change. Only where the record ends up changes.' },
        ],
      },
      scope: {
        title: 'Scope of work',
        subtitle: 'The first stage is deliberately small. What matters is that one class of mistake stops happening.',
        items: [
          { icon: 'lucide:clipboard-list', title: 'Order records', description: 'Order number, customer, contents, status, and change history.' },
          { icon: 'lucide:package', title: 'Stock and outbound goods', description: 'Stock movement tied to order events, including manual adjustments that stay on the record.' },
          { icon: 'lucide:receipt', title: 'Invoicing and payment', description: 'Invoices, instalments, paid marking, and payment proof stored against the order.' },
          { icon: 'lucide:check-check', title: 'Approval flow', description: 'Internal approval steps that follow the rules already in force at your company.' },
          { icon: 'lucide:bar-chart-3', title: 'Recaps and reports', description: 'Daily and monthly recaps plus exports for bookkeeping.' },
          { icon: 'lucide:key-round', title: 'Roles and access rights', description: 'Separate access for sales, warehouse, finance, and the owner.' },
        ],
      },
      pricing: {
        title: 'Cost and duration range',
        subtitle: 'The exact figure follows a locked scope. What we can state now is the entry point and what moves your position inside the range.',
        headline: 'Transaction and operations system',
        range: 'From Rp 25 million',
        lowPrice: '25000000',
        duration: 'Delivery in 4 to 12 weeks',
        note: 'The entry point and duration above follow the Web App Custom package already published on our website development page. The upper bound depends on the final scope and is written into the proposal before work begins.',
        noteLinkLabel: 'Check the Web App Custom package on our website development page',
        noteLinkTo: '/layanan/jasa-pembuatan-website#paket-harga',
        factorsTitle: 'What decides your position inside the range',
        factors: [
          { icon: 'lucide:git-branch', title: 'Number of order channels', description: 'A single order channel is not the same as orders arriving from several channels at once.' },
          { icon: 'lucide:package', title: 'Whether physical stock is involved', description: 'A service business needs no stock movement, and that removes a large part of the work.' },
          { icon: 'lucide:credit-card', title: 'How payment is accepted', description: 'Marking an invoice paid by hand is simpler than connecting to a payment provider licensed by Bank Indonesia.' },
          { icon: 'lucide:users-round', title: 'Roles and approval steps', description: 'The more steps an order must pass, the more there is to test.' },
          { icon: 'lucide:file-input', title: 'Condition of the data to migrate', description: 'A consistent spreadsheet moves faster than files whose shape changes every month.' },
          { icon: 'lucide:plug', title: 'Connections to other systems', description: 'Connecting to the bookkeeping or shipping system you already use adds work.' },
        ],
      },
      caseStudy: {
        kicker: 'Case Study',
        title: 'Multi-workspace sales system',
        sector: 'Sales and business operations sector',
        description: 'We built a sales system covering the deal pipeline, quotations, invoices, a document portal customers open without an account, per-role data scope, and payment. It is our own product rather than commissioned client work, and it runs in production. A single deployment holds many workspaces, with data separated at the database schema level.',
        points: [
          'Deal pipeline with configurable stages',
          'Quotations and invoices rendered to PDF on the server',
          'Account-free document portal for approval and payment proof upload',
          'Payment through a provider licensed by Bank Indonesia',
        ],
        note: 'What matters here: the hard part is not building an order form, it is keeping one number the same across the system while many people change it at once.',
        ctaLabel: 'See the full portfolio',
      },
      related: {
        title: 'Other pages you may need',
        subtitle: 'If your problem is not transactions after all, these three are closer.',
        items: [
          { icon: 'lucide:hard-hat', title: 'Safety reporting and documentation system', description: 'For occupational safety reporting duties and safety training providers.', to: '/layanan/sistem-pelaporan-k3' },
          { icon: 'lucide:stethoscope', title: 'Clinic and medical record system', description: 'For healthcare facilities whose system exists but is not connected yet.', to: '/layanan/sistem-informasi-klinik' },
          { icon: 'lucide:globe', title: 'Website development', description: 'If what you need first is a public page rather than an internal system.', to: '/layanan/jasa-pembuatan-website' },
        ],
      },
      faq: {
        title: 'Questions that come up often',
        items: [
          { question: 'We tried an off-the-shelf app and it did not fit, what went wrong?', answer: 'Usually not the app. Off-the-shelf apps are built from an average workflow, while what keeps your business running is often the step that is not average. When the two collide, the team picks the faster route and the system is abandoned.' },
          { question: 'Do we have to replace every system at once?', answer: 'No, and we do not recommend it. What works most often is taking the one part that causes the most mistakes, fixing it, then checking whether the next part still needs work at all.' },
          { question: 'What if the team wants to keep taking orders in a messaging app?', answer: 'That is fine. Forcing customers onto another channel is the fastest way to lose orders. What we tidy up is what happens after the order is received, not how customers reach you.' },
          { question: 'How much should the first stage cover?', answer: 'Enough to stop the single most frequent class of mistake. If the first stage already touches five areas at once, the scope usually needs cutting again.' },
          { question: 'Can spreadsheet data be migrated?', answer: 'Yes, as long as the columns are consistent. Files whose shape changes every month need tidying first, and that is separate work we list separately in the proposal.' },
          { question: 'Can the system accept payments?', answer: 'Yes, through a payment provider licensed by Bank Indonesia. Registration and the agreement with that provider are in your own business name, not ours.' },
          { question: 'Who owns the source code?', answer: 'The source code becomes fully yours once the project is complete and payment is settled.' },
        ],
      },
      cta: {
        title: 'Tell us about one order that slipped this month',
        subtitle: 'One real example is more useful than a requirements list. From there we can point at the part to fix first.',
        button: 'Send Brief',
      },
      schema: {
        serviceName: 'Transaction and Operations Management System Development',
      },
    },
  },
  blog: {
    title: 'Articles & Tips on SEO, Web Development, Digital Marketing',
    description: 'Articles, guides, and tips about SEO, web development, digital marketing, and business growth strategies in Indonesia.',
    kicker: 'Article',
    browseLabel: 'Browse topics',
    browseDescription: 'Use a clearer category rail so the article list feels easier to scan on both mobile and desktop.',
    showMoreTopics: 'Show more topics',
    showLessTopics: 'Show fewer topics',
    hero: {
      title: 'Insights & guides for <span class="ca-gradient-text">digital growth</span>',
      subtitle: 'Tips, tutorials, and insights from the CoreAsia team to help you understand technology and make better business decisions.',
    },
    readMore: 'Read more',
    readTime: 'min read',
    noArticles: 'No articles yet. Stay tuned for our latest content.',
    defaultAuthor: 'CoreAsia Team',
    coverEyebrow: 'CoreAsia Journal',
    coverTagline: 'Digital insights that feel polished, relevant, and ready to execute.',
    relatedTitle: 'Related articles',
    relatedDescription: 'Keep exploring similar topics that connect naturally with this article.',
    productsTitle: 'CoreAsia products',
    productsDescription: 'If this topic matches your business needs, explore the CoreAsia products closest to that use case.',
    productsRoadmapTitle: 'More products in the pipeline',
    noRelatedArticles: 'No related articles are available yet.',
    categories: {
      all: 'All',
      general: 'General',
      bisnis: 'Business & Technology',
      seo: 'SEO & Marketing',
      teknologi: 'Technology',
      marketing: 'Marketing',
      edukasi: 'Education',
      webDevelopment: 'Web Development',
      business: 'Business & Technology',
      tutorial: 'Tutorial',
    },
    cta: {
      title: 'Need a digital solution?',
      subtitle: 'Contact CoreAsia to discuss your business technology needs.',
      button: 'Contact Us',
    },
  },
  faqPage: {
    title: 'FAQ - Common Questions About CoreAsia Web Services',
    description: 'Answers to frequently asked questions about website development, custom web apps, web monitoring dashboard, pricing, and how CoreAsia works.',
    heading: 'Frequently Asked Questions',
    subtitle: 'Find answers to common questions about CoreAsia services.',
    contactNote: "Can't find your answer? Contact our team via",
    contactCta: 'contact page',
    categories: {
      general: {
        label: 'General',
        items: [
          { question: 'What is CoreAsia?', answer: 'CoreAsia Teknologi is a digital agency and software house based in Jakarta that builds digital products, provides web development services, and offers a website monitoring dashboard (Pantau).' },
          { question: 'Does CoreAsia serve clients outside Jakarta?', answer: 'Yes, we serve clients across Indonesia, from Surabaya, Bandung, Semarang, Yogyakarta, Medan, and Makassar to Bali. All processes are conducted online.' },
          { question: 'How do I get started?', answer: 'Contact us via WhatsApp or our contact page for a free consultation. We will discuss your needs and provide a suitable proposal.' },
        ],
      },
      website: {
        label: 'Web Development',
        items: [
          { question: 'How much does a website cost?', answer: 'Landing pages start from Rp 3 million, company profiles from Rp 5 million, e-commerce from Rp 10 million, and custom web apps from Rp 25 million.' },
          { question: 'How long does it take to build a website?', answer: 'Typically 2-6 weeks for a company profile, and 4-12 weeks for custom web apps depending on complexity.' },
          { question: 'Are all websites mobile-friendly?', answer: 'Yes, all websites we build are fully responsive and optimized for desktop, tablet, and mobile devices.' },
        ],
      },
      monitoring: {
        label: 'Web Monitoring (Pantau)',
        items: [
          { question: 'What is Pantau?', answer: 'Pantau is a website monitoring dashboard by CoreAsia that combines Google Analytics 4, Search Console, keyword ranking, SEO audit, and AI assistant in one place.' },
          { question: 'Is Pantau free?', answer: 'Yes, the Starter plan is free forever for 1 website with 7-day data, 3 AI queries per day, and 15 keyword rankings.' },
          { question: 'How much does Pantau cost?', answer: 'Professional Rp 250,000/mo (5 websites), Business Rp 600,000/mo (15 websites), Enterprise Rp 1,500,000/mo (30 websites). Self-Hosted option also available.' },
        ],
      },
      pricing: {
        label: 'Pricing & Payment',
        items: [
          { question: 'What payment methods are accepted?', answer: 'Bank transfer, Virtual Account (BCA, BNI, Mandiri, BRI, Permata), QRIS, and other options through payment gateway.' },
          { question: 'Can I pay in installments?', answer: 'Yes, for web development projects, payments can be split according to agreed milestones.' },
        ],
      },
    },
  },
  portfolio: {
    title: 'Portfolio & Case Studies - CoreAsia Digital Projects',
    description: 'See the CoreAsia project portfolio: a training and certification system built for a client, a sales CRM, a website monitoring dashboard, desktop apps, and the company site.',
    kicker: 'Portfolio',
    heading: 'Projects We Have Built',
    subtitle: 'From concept to production. The first three carry written case studies where every figure can be traced to a file or a live request; the rest are products we build and run ourselves.',
    items: [
      {
        title: 'Occupational Safety Training and Certification System',
        category: 'Third-Party Client',
        description: 'A public website and an operations console for an occupational safety and health training and certification provider. Prospective participants read the training catalogue and class schedule and register straight from the site, while the provider handles registrations, sales through to invoices, articles, and galleries from a single console with access rights set per user. What we name here is the sector, not the institution.',
        highlights: ['The sitemap grew from 11 pages when search monitoring was set up to 150 pages today', 'The catalogue and articles are edited by the provider through the console, with no code change needed', 'Page copying by another domain was answered with three protective layers and a copyright report', 'Connections to the site are forced over encryption and page content is limited to approved sources'],
        meta: ['Development activity December 2025 to June 2026', 'Built by one developer', 'Evidence re-checked 7 September 2026'],
      },
      {
        title: 'LeadKu by CoreAsia',
        category: 'SaaS Product',
        description: 'A sales CRM that holds many workspaces at once. One place to run the sales pipeline, issue quotes and invoices, share documents with clients through an account-free link, limit what each role can see, and ask a sales assistant named Leo about the pipeline. Every customer company keeps its own data, with nothing shared between them.',
        link: 'https://leadku.coreasia.id',
        highlights: ['Every customer company keeps its own separate data space', 'Sales assistant answers appear as they are written, without waiting for the full reply', 'Quotes and invoices come out as PDFs ready to send', 'Subscriptions are paid through a Bank Indonesia licensed payment provider'],
        meta: ['Development activity March to August 2026', 'Built by one developer', 'Evidence re-checked 7 September 2026'],
      },
      {
        title: 'Pantau by CoreAsia',
        category: 'SaaS Product',
        description: 'A website monitoring dashboard that brings visitor data, search results, keyword rankings, SEO checks, a question and answer assistant, and scheduled PDF reports onto one screen. Used to review how a site is performing without moving between tools.',
        link: 'https://pantau.coreasia.id',
        highlights: ['Visitor, search, and page speed data pulled straight from the official sources', 'Page speed scores stored as history, not just the current number', 'Recurring PDF reports publish themselves on the schedule you set', 'Fully bilingual interface, 2,105 text keys per language'],
        meta: ['Development activity March to August 2026', 'Built by one developer', 'Evidence re-checked 7 September 2026'],
      },
      {
        title: 'CoreAsia Download Manager',
        category: 'Desktop & Mobile App',
        description: 'A cross-platform app for saving files and media from the web on macOS, Windows, and Android. Paste a link, send via Android Share Sheet, or let the browser companion detect downloadable items on your open page.',
        link: 'https://coreasia.id/products/downloader',
        highlights: ['Downloads run side by side and survive closing the app', 'Resolution and subtitle files are chosen before the download starts', 'Chrome, Edge & Firefox companion plus Android Share Sheet & Media Grabber', 'Separate one-time lifetime licenses for Desktop (1 Mac + 1 Windows) and Android (1 device)'],
        meta: ['Used by individuals, installed directly on their own devices', 'Available for macOS, Windows 10/11, and Android 8.0+ (Google Play & Direct APK)', 'Free to try for five days before buying'],
      },
      {
        title: 'CoreAsia Mounter',
        category: 'Desktop App',
        description: 'A small macOS menu-bar utility that makes NTFS drives writable on Apple Silicon Macs. A drive is recognised and ready as soon as it is plugged in, with nothing extra installed into the operating system and no lowering of the Mac security settings.',
        link: 'https://coreasia.id/products/mounter',
        highlights: ['The Mac security settings stay untouched', 'Drives are recognised and mounted on their own when plugged in', 'The part that needs elevated rights is kept apart from the app', 'Reading a drive is free, writing is unlocked by a licence'],
        meta: ['Used by individuals on Apple Silicon Macs', 'Reading free forever, writing paid once with no subscription', 'Writing can be tried free for one day'],
      },
      {
        title: 'CoreAsia Beres',
        category: 'SaaS Product',
        description: 'Four browser-based tools for tidying up files and number lists. Photo and PDF compression are free with no account. BerkasKilat resizes a complete set of CPNS, SNBT, and SPMB application files using official institution presets, while RapiKontak normalises phone number lists to the 62 format and drops duplicates and invalid entries.',
        link: 'https://tools.coreasia.id',
        highlights: ['Two free tools with no usage limit', 'Paid once by scanning a payment code, no account and no subscription', 'Files are deleted automatically once processing finishes'],
        meta: ['Used by entrance exam applicants, sellers, and group admins', 'Runs in the browser, nothing to install', 'Two tools free and two paid once'],
      },
      {
        title: 'CoreAsia Landing & CMS',
        category: 'Company Website',
        description: 'The CoreAsia company site itself, including the product pages, service pages, and articles. Page content is written and published from the operations console in two languages, so the text you are reading now can be replaced without waiting for a code change.',
        highlights: ['Every page is available in Indonesian and English', 'Articles are written and published through the editor in the console', 'Each page carries structured data so search engines can read it', 'Pages open quickly because part of the site is prepared before it is requested'],
        meta: ['CoreAsia own site, not client commissioned work', 'Live at coreasia.id, this page is part of it', 'Open to the public, no account needed'],
      },
    ],
    viewProject: 'View Project',
    cta: {
      title: 'Have a digital project?',
      subtitle: 'Tell us your idea. We help from concept to deployment.',
      button: 'Discuss Your Project',
    },
  },
  legal: {
    kicker: 'Legal',
    privacy: {
      title: 'Privacy Policy',
      description:
        'CoreAsia privacy policy explains how we collect, use, and protect your personal information.',
      lastUpdated: 'Last updated: October 27, 2026',
      sections: {
        informationCollected: {
          title: '1. Information We Collect',
          content: '{company} collects information that you voluntarily provide through our website forms, including:',
          items: ['Full name', 'Email address', 'WhatsApp number (optional)', 'Business requirements shared through the form'],
        },
        informationUsage: {
          title: '2. How We Use Information',
          content: 'The information collected is used to:',
          items: [
            'Respond to your consultation requests and inquiries',
            'Provide relevant information about our services',
            'Improve service quality and user experience',
          ],
        },
        dataProtection: {
          title: '3. Data Protection',
          content: 'We apply reasonable security measures to protect your personal information from unauthorized access, alteration, disclosure, or destruction.',
        },
        dataSharing: {
          title: '4. Information Sharing',
          content: 'We do not sell, trade, or rent your personal information to third parties. Information is only shared when needed to fulfill your service request.',
        },
        cookies: {
          title: '5. Cookies and Tracking Technologies',
          content: 'This website uses technical cookies required for core functionality. We do not use third-party tracking cookies without consent.',
        },
        userRights: {
          title: '6. Your Rights',
          content: 'You have the right to:',
          items: [
            'Request access to your personal data',
            'Request correction of inaccurate data',
            'Request deletion of your personal data',
            'Withdraw consent for data usage',
          ],
        },
        policyChanges: {
          title: '7. Policy Changes',
          content: 'We may update this privacy policy from time to time. Changes will be communicated through this page.',
        },
        contact: {
          title: '8. Contact Us',
          content: 'For questions about this privacy policy, contact us at {email}.',
        },
      },
    },
    terms: {
      title: 'Terms and Conditions',
      description:
        'Terms and conditions for using CoreAsia services. Please review them carefully before using our services.',
      lastUpdated: 'Last updated: February 2026',
      sections: {
        generalTerms: {
          title: '1. General Terms',
          content: 'By accessing and using the {company} website, you agree to be bound by these terms and conditions.',
        },
        serviceDescription: {
          title: '2. Service Description',
          content: '{company} provides technology services including:',
          items: [
            'SaaS LMS platform for certification bodies and training centers',
            'Venture partnership programs with revenue-sharing models',
            'Custom enterprise solutions for organizational needs',
          ],
        },
        websiteUsage: {
          title: '3. Website Usage',
          content: 'You agree to:',
          items: [
            'Use the website only for lawful purposes',
            'Avoid actions that may damage or disrupt website functionality',
            'Provide accurate information in contact forms',
          ],
        },
        intellectualProperty: {
          title: '4. Intellectual Property',
          content: 'All content on this website, including text, graphics, logos, and source code, belongs to {company} and is protected by applicable copyright law.',
        },
        liabilityLimitation: {
          title: '5. Limitation of Liability',
          content: '{company} strives to keep the information on this website accurate. However, we do not guarantee that all information is always current or error-free.',
        },
        serviceAgreement: {
          title: '6. Service Agreement',
          content: 'Specific service agreements for SaaS, venture, or enterprise work will be governed by separate contracts between {company} and the client.',
        },
        applicableLaw: {
          title: '7. Governing Law',
          content: 'These terms and conditions are governed by the laws of the Republic of Indonesia.',
        },
        termsChanges: {
          title: '8. Changes to Terms',
          content: '{company} may update these terms and conditions at any time. Changes become effective after publication on this page.',
        },
        contact: {
          title: '9. Contact Us',
          content: 'For questions about these terms and conditions, contact us at {email}.',
        },
      },
    },
    downloaderPrivacy: {
      title: 'CoreAsia Download Manager Privacy Policy',
      description:
        'CoreAsia Download Manager privacy policy (macOS, Windows 10/11 & Android 8.0+ apps plus Chrome, Edge & Firefox extension): download history and URLs stay locally on your device.',
      lastUpdated: 'Last updated: December 2026',
      sections: {
        intro: {
          title: '1. Summary',
          content: 'CoreAsia Download Manager ("CAD") is a download manager for macOS (Apple Silicon), Windows 10/11, and Android 8.0+ (via Google Play and Direct APK) with a companion browser extension for Chrome, Edge, and Firefox, operated by {company} (CoreAsia). Download processing happens locally on your device. We never upload your download history, file names, downloaded contents, or URLs to our servers, and we never sell personal data. Network processing is strictly limited to: (a) purchase transactions processed by the seller of record ({mor}, or Google Play Billing on Android) under its privacy policy; (b) online device-locked license activation and verification; (c) pseudonymized technical diagnostics that you can switch off anytime in Settings; and (d) disclosures required by applicable law.',
        },
        controller: {
          title: '2. Data Controller & Roles',
          content: '{company} is the data controller for the desktop application, license activation, and technical diagnostics. For purchases, {mor} acts as Merchant of Record and controller/processor of your payment data (name, email, billing address, card/tax data) per its privacy policy; {company} never stores your payment card data. Privacy requests may be sent to {email}.',
        },
        extension: {
          title: '3. Browser Extension (Chrome, Edge & Firefox)',
          content: 'The companion extension detects downloadable media and in-browser file exports on the page you are viewing. To perform this locally, the extension requests only these permissions:',
          items: [
            'The active tab URL and media links (video, audio, or document files) present on the page you open',
            'webNavigation and scripting permissions solely to detect embedded media players and capture in-browser blob exports locally for forwarding to your desktop app',
            'ONLY when you initiate a download that requires it: cookies for the relevant site so the local desktop app can save content that requires your logged-in session',
          ],
        },
        extensionLocal: {
          title: '4. Where Extension Data Is Sent',
          content: 'All extension data is sent ONLY to the CoreAsia Download Manager desktop app running LOCALLY on your computer at loopback address 127.0.0.1:15151 (localhost). It is NEVER sent to CoreAsia servers or any third party. The extension shows no ads, sells no data, and never tracks browsing history.',
        },
        desktop: {
          title: '5. Desktop Application (macOS & Windows)',
          content: 'The desktop application runs locally on your Mac or Windows PC and:',
          items: [
            'Downloads the files you request directly from their source to your chosen folder',
            'Stores settings, queue state, and download history LOCALLY on your device',
            'Never uploads your download history, file titles, or URLs to our servers',
          ],
        },
        license: {
          title: '6. Online Device-Locked License Activation',
          content: 'Activation requires no user account. When you activate a Desktop License (1 Mac + 1 Windows PC) or a standalone Android License (1 Android device), the app contacts our activation server to bind the device slot and verify license status. The payload is limited to: your license key, purchase email for ownership verification, an optional holder name, a one-way hashed device identifier (never raw hardware serials), platform (macos/windows/android), app version, and OS version. A signed Ed25519 license state is cached locally (with a 14-day offline grace window on Android); refunds, disputes, or chargebacks trigger automatic server-side revocation.',
        },
        trial: {
          title: '7. Trial Period',
          content: 'The 5-day free trial is tracked using a local timestamp on your device. No account or payment method is required to use the trial.',
        },
        diagnostics: {
          title: '8. Pseudonymized Technical Diagnostics',
          content: 'To monitor release reliability and fix crashes, CAD sends minimal technical events using a random pseudonymized installation identifier (install_id: not linked to your personal identity). You can disable diagnostics at any time under Settings → General. Events are strictly limited to 12 event types: install, app_open, activate, deactivate, download_started, download_completed, format_selected, update_applied, crash, trial_expired, paywall_shown, and buy_click: along with app version, OS version, and coarse country code (derived at the network edge without storing raw IP addresses in the event table). We NEVER send URLs, filenames, download contents, or browsing history. Diagnostic records are retained for at most 12 months, and deletion may be requested via {email}.',
        },
        legalBasis: {
          title: '9. Legal Bases & Cross-Border Transfers',
          content: 'Our legal bases: performance of a contract (processing your purchase and license), consent (optional diagnostics), and legitimate interests (security and product improvement). Purchase data may be processed outside your country of residence (e.g., via {mor} in the United States) with safeguards required by applicable law (e.g., standard contractual clauses).',
        },
        security: {
          title: '10. Data Security & Breach Notification',
          content: 'We apply reasonable technical and organizational measures to protect data, but no method of transmission or storage is 100% secure; we cannot guarantee absolute security. If a personal-data breach occurs that poses a risk to you, we will notify you and the competent authority within the time limits required by applicable law: including no later than 3x24 hours under the Indonesian PDP Law No. 27 of 2022, and, where applicable, without undue delay / within 72 hours under GDPR Article 33.',
        },
        noSale: {
          title: '11. No Sale of Data',
          content: 'We do not sell, rent, or trade your personal data to third parties.',
        },
        rights: {
          title: '12. Your Rights',
          content: 'Because most data is stored locally on your device, you remain in full control. Depending on your jurisdiction (e.g., EU/UK under GDPR/UK GDPR, or Indonesia under the PDP Law), you have the right to: access, rectify, erase, restrict, or object to processing of your personal data, request portability, and withdraw consent at any time without affecting prior lawful processing. For payment data, submit a request through us or directly to {mor}. You also have the right to lodge a complaint with the competent data-protection authority (e.g., the Indonesian PDP Authority, or an EU/UK data-protection authority). Contact us at {email}. You can exercise these rights directly as follows:',
          items: [
            'Delete history, settings, and app data directly from your device',
            'Turn off optional diagnostics at any time',
            'Remove the app and extension to stop all related data processing',
          ],
        },
        retention: {
          title: '13. Data Storage and Retention',
          content: 'Settings, license, and download history are stored locally on your device until you delete them. We do not keep copies of that data on our servers. Optional diagnostics data (if you enable it) is retained for at most 12 (twelve) months, then deleted or anonymized. License-activation data is retained for the license term for support and anti-abuse purposes. Purchase data is retained by {mor} per its policies and tax obligations.',
        },
        recipients: {
          title: '14. Data Recipients / Sub-processors',
          content: 'Our categories of data recipients are limited to: (a) {mor} (seller of record / payment processor); (b) our analytics/diagnostics provider (only for the optional diagnostics data you enable); and (c) infrastructure/hosting providers supporting our limited services. We do not share your personal data with others except as described in this Policy or required by law.',
        },
        thirdPartyContent: {
          title: '15. Third-Party Content/Sites',
          content: 'This Policy covers only the handling of data by CAD. Third-party content, sites, and services you access through CAD are governed by their own policies and terms, beyond our control. Responsibility for the legality of content you download is governed by the Terms of Use.',
        },
        changes: {
          title: '16. Policy Changes',
          content: 'We may update this Policy from time to time, marked by a revision date on this page. For material changes to how we process personal data, we will give reasonable notice (in-app or on this page) before they take effect and: where required by law: request your renewed consent.',
        },
        governingLaw: {
          title: '17. Governing Law',
          content: 'This privacy policy is governed by and interpreted under the laws of the Republic of Indonesia. CoreAsia Download Manager is operated by {company}.',
        },
        contact: {
          title: '18. Contact Us',
          content: 'For questions about the CoreAsia Download Manager privacy policy, contact us at {email}.',
        },
      },
    },
    downloaderTerms: {
      title: 'CoreAsia Download Manager Terms and Conditions',
      description:
        'Terms and conditions for using CoreAsia Download Manager (macOS, Windows 10/11 & Android 8.0+ apps plus Chrome, Edge & Firefox extension). Please review them carefully before using the product.',
      lastUpdated: 'Last updated: December 2026',
      sections: {
        intro: {
          title: '1. General Terms',
          content: 'CoreAsia Download Manager ("CAD") is a download manager for macOS (Apple Silicon), Windows 10/11 (64-bit), and Android 8.0+ (official Google Play and Direct APK) with a companion browser extension for Chrome, Edge, and Firefox, operated by {company} (CoreAsia). By downloading, installing, or using CAD, you agree to be bound by these terms and conditions.',
        },
        natureRoles: {
          title: '2. Nature of the Tool, No Hosting, & Roles of the Parties',
          content: 'CAD is a general-purpose, dual-use tool that runs and processes entirely on your device. {company} does not host, store on our servers, copy, index, cache, mirror/proxy, re-upload, or distribute any content you access or download through CAD. All content is transferred directly from third-party sources to your device; we are not an intermediary, provider, or publisher of that content. CAD has substantial lawful uses, including downloading content you own, openly licensed content, or content for which you have obtained permission. Roles of the parties: {company} is the licensor of the CAD software. {mor} is the seller of record (Merchant of Record) for your purchase; {mor} - not {company} - is your counterparty to the sale and handles payment, invoicing, taxes, and seller obligations under applicable law. The {mor} terms and policies govern that sale. The {company} refund policy is an additional goodwill policy layered on top of your statutory rights, which are fulfilled through {mor}.',
        },
        license: {
          title: '3. License Grant & Lifetime Definition',
          content: 'We grant you a limited, non-exclusive, non-transferable personal license matching the SKU purchased: a Desktop License covers 1 (one) macOS computer and 1 (one) Windows PC that you own simultaneously; a standalone Android License covers 1 (one) Android 8.0+ device that you own. Desktop and Android licenses are sold separately. You may self-transfer a device slot once every 30 days via Settings → License → Deactivate, or contact {email} if an older device is lost or broken. "Lifetime License" means a one-time payment with no recurring subscription covering the current major version line (including all minor updates and fixes in that line); optional upgrades to a future major version (e.g., v2.0) may be offered separately. If the product is ever discontinued, your license continues working on the last released version. You may not resell, rent, publish, or share license keys.',
        },
        trial: {
          title: '4. Trial Period',
          content: 'CAD offers a free 5-day trial with all core features enabled. After the trial ends, you need to activate a Lifetime License to continue using the app. The trial is tracked using a local timestamp on your device.',
        },
        pricing: {
          title: '5. Payment and Licensing',
          content: 'Prices may change at any time for new purchases; price changes do not affect a license you have already bought. The seller of record (Merchant of Record) for the transaction is {mor}, which processes payment, invoicing, and applicable taxes per its policies. Available licenses:',
          items: [
            'Desktop Lifetime License: one-time payment with no recurring fees, covering 1 Mac (Apple Silicon) + 1 Windows PC (64-bit)',
            'Android Lifetime License: one-time payment with no recurring fees, standalone license for 1 Android 8.0+ device (sold separately from Desktop)',
            'Purchase, invoicing, and applicable VAT/GST are handled by {mor} as Merchant of Record at checkout',
          ],
        },
        refund: {
          title: '6. Refund Policy',
          content: 'We offer a 14 (fourteen)-day money-back guarantee from the date of a Lifetime license purchase: no reason required, declined only where abuse is established: plus a free 5-day trial before purchase. Outside that window, requests are reviewed case-by-case, in particular for technical issues that make the app unusable and that we cannot resolve. When a refund or dispute is approved, the related license legally ends and is no longer valid for use. Purchases are processed by {mor} as Merchant of Record. This policy does not limit your mandatory statutory consumer rights under applicable law. Full terms, exceptions, and how to request are set out in our Refund Policy at coreasia.id/downloader/refund; in case of any conflict, the Refund Policy prevails. Contact us at {email}.',
        },
        acceptableUse: {
          title: '7. Acceptable Use',
          content: 'CoreAsia Download Manager is a general-purpose tool for managing downloads. You are solely responsible for ensuring that each download is lawful in your jurisdiction and does not infringe third-party rights. You must not use CAD to remove, bypass, or circumvent technological protection measures / digital rights management (DRM) or access controls, to the extent prohibited by applicable law (including Article 52 of the Indonesian Copyright Law and comparable anti-circumvention provisions). CAD is not intended for, and must not be used to, defeat paywalls, DRM, or paid-access restrictions without authorization. You MUST:',
          items: [
            'Only download content you own the rights to, or that you are permitted to download',
            'Comply with the terms of service, copyright, and rules of the third-party sites the content comes from',
            'Not use CAD to break the law or infringe the rights of others',
          ],
        },
        sanctions: {
          title: '8. Sanctions/Export Compliance & Availability',
          content: 'You represent that you are not located in, and do not use CAD for or on behalf of any party in, any jurisdiction or list subject to sanctions or export restrictions that prohibit provision of this software, and that your use complies with applicable export-control and sanctions laws. {company} may restrict or discontinue availability of CAD in certain jurisdictions to comply with law.',
        },
        indemnity: {
          title: '9. Indemnification: Business Users',
          content: 'This clause applies only to business/commercial users and does not apply to consumers (natural persons using CAD outside their trade or profession). To the extent permitted by applicable law, if you are a business user, you agree to defend, indemnify, and hold harmless {company} and its affiliates, directors, and employees from any third-party claims, demands, suits, losses, liabilities, fines, damages, costs, and expenses (including reasonable legal fees) arising out of or relating to: (a) your use of CAD; (b) content you download, store, or distribute using CAD; (c) your breach of these Terms or Section 7 (Acceptable Use); or (d) your infringement of any third-party copyright, trademark, privacy, or other rights, or of any third-party site/service Terms of Service. This obligation survives termination of your license. Consumers: If you are a consumer, you bear no indemnification obligation under these Terms. This does not relieve you of liability under law for your own unlawful acts.',
        },
        acceptableUseLiability: {
          title: '10. Responsibility for Use',
          content: 'CoreAsia Download Manager is a general-purpose tool; you are fully responsible for how you use it and for the content you download. {company} is not responsible for misuse of the app, including downloading content that infringes copyright or third-party terms.',
        },
        thirdParty: {
          title: '11. Third-Party Services and Sites',
          content: 'CAD may interact with third-party sites and services. We do not control and are not responsible for the availability, content, or policies of those third-party sites. Changes to third-party sites may affect certain download functionality.',
        },
        warranty: {
          title: '12. Disclaimer of Warranties (As-Is)',
          content: 'CAD is provided "as-is" and "as-available," without warranties of any kind, express or implied. To the maximum extent permitted by applicable law, we EXPRESSLY DISCLAIM all implied warranties, including merchantability, fitness for a particular purpose, non-infringement, title, and quiet enjoyment. We do not warrant that CAD will be error-free, uninterrupted, secure, or compatible with every site, service, or device configuration. Consumer safeguard (affirmative): If you are a consumer, nothing in this Section excludes, limits, or affects your statutory warranties and rights that cannot be waived under the consumer-protection law of your country of residence: including the Indonesian Law No. 8 of 1999 and, where applicable to you, EU/UK consumer law (including rights to conformity of digital content). The exclusions in this Section do not apply to consumers to the extent such mandatory law prohibits them. Seller conformity/warranty obligations are fulfilled through {mor} as seller of record (see Section 2).',
        },
        liability: {
          title: '13. Limitation of Liability',
          content: '(1) Exclusion of damages (general, with consumer carve-out). To the extent permitted by applicable law, {company} is not liable for indirect, incidental, special, consequential, or punitive damages, including loss of data, loss of profits, or business interruption, arising from use of or inability to use CAD. (2) Aggregate cap: business users only. For business/commercial users, to the extent permitted by law, total aggregate liability of {company} arising out of or relating to CAD, the license, or these Terms - whether in contract, tort (including negligence), or otherwise - shall not exceed the license fees actually received by {company} for the relevant product in the 12 (twelve) months preceding the event giving rise to the claim. This cap is cumulative across all claims and does not reset per event. (3) Consumers (affirmative). The aggregate cap in (2) does not apply to consumers. Our liability to consumers is determined by applicable law; nothing in this Section limits liability to consumers below the levels guaranteed by mandatory consumer law (including the Indonesian Law No. 8 of 1999 and, where applicable, EU/UK consumer law). (4) Non-derogable carve-out & severability. Nothing in Sections 12 and 13 excludes or limits liability that cannot be excluded under law, including for: (i) death or personal injury caused by our negligence; (ii) fraud or fraudulent misrepresentation; (iii) gross negligence or willful misconduct; and (iv) non-waivable consumer statutory rights. If any limitation is held unenforceable, it is severable and the remainder stays in full force.',
        },
        termination: {
          title: '14. Termination & Automatic Revocation',
          content: 'We reserve the right to terminate or suspend your license if you violate these terms and conditions. You may also stop using CAD at any time by removing the app and extension from your device. The license terminates automatically and is revoked server-side (along with all bound macOS, Windows, or Android device slots) immediately when your payment is fully refunded, reversed, or charged back. Any use of CAD after valid termination is unlicensed use and breaches these Terms. Consumer-rights exception: lawful use while exercising your statutory refund or withdrawal rights is not treated as a breach until the refund/withdrawal is finalized.',
        },
        disputeResolution: {
          title: '15. Governing Law & Dispute Resolution',
          content: 'These Terms are governed by the laws of the Republic of Indonesia, without regard to conflict-of-laws rules. Tiered resolution: Any dispute shall first be addressed amicably via our official contact within 30 (thirty) days before any formal proceedings. Forum: business users: For business/commercial users, unresolved disputes are subject to the exclusive jurisdiction of the competent courts in Jakarta, Indonesia, and any claim must be brought within 1 (one) year of the event giving rise to it, to the extent permitted by law. Forum & time limit: consumers (affirmative): The Jakarta forum and the 1 (one) year time limit above do not apply to consumers. Indonesian consumers may pursue consumer dispute resolution through the Consumer Dispute Resolution Body (BPSK) and/or the District Court of their domicile, under Law No. 8 of 1999. EU/UK and other consumers may rely on the mandatory provisions and bring proceedings in the courts of their domicile, and enjoy the claim/warranty periods guaranteed by their law (e.g., the 2-year statutory guarantee in the EU). Nothing in this Section shortens any period guaranteed by mandatory consumer law. No class-action waiver: We do not require arbitration and do not impose a class-action waiver on consumers. Consumer rights to collective redress guaranteed by law (including Directive (EU) 2020/1828) remain intact.',
        },
        copyright: {
          title: '16. Copyright Policy & Repeat Infringers',
          content: '{company} respects intellectual property rights. CAD hosts no content (see Section 2); accordingly, the DMCA Section 512(c) notice-and-takedown mechanism for hosted content does not fully apply to us. A rights holder who believes CAD is being used to infringe its rights may send written notice to {email} including: (a) identification of the work; (b) the basis of the claim; (c) contact details; and (d) a good-faith statement. Our action is limited to reasonable steps within our control. Repeat-infringer policy: We may suspend or terminate the license of any user who, based on valid notices and/or adequate evidence, is shown on two or more occasions to have used CAD for copyright infringement. Termination for repeat infringement gives rise to no refund.',
        },
        changes: {
          title: '17. Changes to the Terms',
          content: 'We may update these Terms from time to time. Non-material changes take effect upon publication with a revision date. For material changes that are adverse to consumers, we will give reasonable notice (e.g., in-app or on this page) before they take effect, and you may stop using CAD if you do not agree. Changes are not retroactive to rights already acquired through purchases already made, and do not affect your mandatory consumer rights.',
        },
        general: {
          title: '18. General',
          content: '(a) Severability. If any provision is held invalid or unenforceable, it shall be construed/limited minimally to remain effective; if impossible, it is severed and the remainder stays in full force. (b) Entire Agreement & Hierarchy. These Terms together with the Privacy Policy and Refund Policy are the entire agreement regarding CAD and supersede prior communications. Marketing materials are illustrative and not part of the agreement unless confirmed in writing. In case of conflict: refund matters are governed by the Refund Policy; data matters by the Privacy Policy; otherwise by these Terms. For the sale transaction, the {mor} terms as seller of record govern. These Terms do not waive consumer rights to non-misleading information. (c) Force Majeure. We are not liable for delay/failure due to causes beyond our reasonable control (natural disasters, network outages, government action/legal changes, third-party site blocking/changes). This does not remove refund rights or consumer statutory rights. (d) No Waiver. Failure or delay in enforcing a provision is not a waiver; a waiver is valid only if in writing by our authorized representative. (e) Notices. Legal notices to us: {email} (or the registered address of {company}). Notices to you may be given via the app, your purchase email, or this page. (f) Governing Language. These Terms are made in Bahasa Indonesia; translations are provided for convenience. Between business users, the Bahasa Indonesia version prevails in case of discrepancy. For consumers, the version in the language in which these Terms were presented to you (or a language you can understand under mandatory local law) binds you; it may not be used to bind you to a meaning you do not understand.',
        },
        contact: {
          title: '19. Contact Us',
          content: 'For questions about the CoreAsia Download Manager terms and conditions, contact us at {email}.',
        },
      },
    },
    downloaderRecover: {
      title: 'Find Your License Key',
      description: 'Lost your CoreAsia Download Manager license key or switching Mac / Windows PC? Follow these recovery steps: check your purchase email, Gumroad Library, or contact us.',
      subtitle: 'Lost your key or moving to a new Mac or Windows PC? Most cases are solved in two minutes with the steps below: no waiting for support.',
      cta: 'Email us for key recovery',
      ctaSubject: 'CADM license key recovery',
      sections: {
        email: {
          title: '1. Check your purchase email',
          content: 'Your license key is emailed automatically right after purchase: from CoreAsia, and it also appears on your Gumroad receipt. Try this first:',
          items: [
            'Search your inbox for "CoreAsia Download Manager" or "license key".',
            'Check your Spam / Junk / Promotions folders: automated emails sometimes land there.',
            'Make sure you check the exact email address used at checkout (the same email is used to verify ownership during activation).',
          ],
        },
        gumroad: {
          title: '2. Open your Gumroad Library',
          content: 'Every Gumroad purchase is stored permanently in your account. Go to gumroad.com/library, sign in with the email you used to buy, and open "CoreAsia Download Manager": the receipt inside contains your license key and a button to resend it.',
        },
        transfer: {
          title: '3. Switching Mac, Windows PC, or Android device?',
          content: 'A Desktop License covers 1 Mac + 1 Windows PC (separate slots), while a standalone Android License covers 1 Android device. To move to a new device on the same license:',
          items: [
            'On your old device: open CoreAsia Download Manager → Settings → License → "Deactivate this device".',
            'On your new device: open the app → Activate → enter your purchase email and the same license key (self-service transfer is allowed once every 30 days).',
            'Old device no longer accessible (broken/sold)? Email {email} so we can verify your purchase and release that slot server-side.',
          ],
        },
        contact: {
          title: '4. Still stuck? We will help',
          content: 'Email {email} FROM the address you used to purchase, and include your approximate purchase date and order number (shown on your Gumroad receipt). We reply within 24 hours. For your security, never share your license key with anyone.',
        },
      },
    },
    downloaderRefund: {
      title: 'CoreAsia Download Manager Refund Policy',
      description: 'Refund policy for CoreAsia Download Manager: 14-day money-back guarantee for Desktop (1 Mac + 1 Windows) and standalone Android (1 device) Lifetime Licenses, consumer rights, and Merchant of Record ({mor}) terms.',
      lastUpdated: 'Last updated: December 2026',
      sections: {
        intro: {
          title: '1. Overview',
          content: 'This policy explains the refund terms for Lifetime License purchases of CoreAsia Download Manager ("CAD") from {company}, covering both the Desktop License (1 Mac + 1 Windows PC) and the standalone Android License (1 Android device). We provide a free 5-day trial before you buy and a 14-day money-back guarantee for all Lifetime Licenses. This policy is offered in addition to, and does not limit, your mandatory consumer rights under applicable law. Your purchase is processed by {mor} as Merchant of Record.',
        },
        trialFirst: {
          title: '2. Try It Free First',
          content: 'CAD offers a free 5-day trial before purchase. We recommend using this trial to confirm compatibility with your device and needs before buying. The trial is offered as a goodwill gesture and does not limit your cancellation or mandatory consumer rights. Your license key is delivered electronically immediately after purchase.',
        },
        guarantee: {
          title: '3. 14-Day Money-Back Guarantee',
          content: 'For Lifetime licenses, you may request a full refund within 14 (fourteen) days of the purchase date. You do not need to give a reason to request a refund within this period. We will decline a request within this period only where abuse is established, as described in "Abuse Prevention". A refund under this guarantee causes your license to end, as set out in "Effect of Refund on Your License".',
        },
        outsideWindow: {
          title: '4. Requests Outside the 14-Day Window',
          content: 'Requests outside the 14-day guarantee window fall outside this guarantee and create no entitlement to a refund. At our discretion and in good faith, we may still consider them on a case-by-case basis: in particular where there is (i) a technical issue that makes the application unusable and that we cannot resolve within a reasonable time; (ii) a verifiable duplicate or accidental purchase; or (iii) a product that materially fails to match our official description. For accidental duplicate purchases, we refund the extra (duplicate) copy, not a license you keep and use. Nothing here limits broader rights you may have under applicable law, which still apply.',
        },
        effect: {
          title: '5. Effect of Refund on Your License',
          content: 'When your refund request is approved and the funds are returned, the CAD license tied to that purchase legally ends and is no longer valid for use as of the refund date. You agree to stop using CAD and to delete the application and the license key from all your devices. Any use, copying, sharing, or resale of the license key after a refund is unlicensed use and a breach of our Terms of Use, which we may act on under applicable law. By requesting and accepting a refund, you agree to these terms.',
        },
        abuse: {
          title: '6. Abuse Prevention',
          content: 'We may decline or limit refund requests we reasonably consider to be abuse of this policy: including, without limitation: repeated or patterned requests, serial buy-then-refund behavior, signs of license-key use after a prior refund, sharing or reselling a key, or purchases that appear intended to obtain temporary access without paying. Refunds are generally granted once per customer for the same product, unless we decide otherwise. A CAD license is granted to a single user for reasonable use on devices you own; it is personal and non-transferable. You must not share, resell, publish, or distribute your license key.',
        },
        digitalConsent: {
          title: '7. Digital Content & Consent to Immediate Performance (EU/UK)',
          content: 'For EU/UK consumers, the 14-day right of withdrawal for digital content/services may be lost only if all three of the following are met before performance begins: (a) you give prior explicit consent for performance to begin immediately; (b) you acknowledge that you thereby lose the 14-day right of withdrawal; and (c) you receive confirmation on a durable medium (e.g., email). This durable-medium confirmation is provided by {mor} as seller of record. If any of these is not met, this waiver is void and you retain the right to withdraw and obtain a full refund as provided by law, even if the download has begun. In all cases, this does not remove our 14-day money-back guarantee, which we continue to offer as a commercial policy, and does not limit your statutory rights.',
        },
        statutory: {
          title: '8. Your Statutory Rights',
          content: 'This policy and guarantee are offered in addition to, and do not limit, the mandatory consumer rights you have under applicable law: including cancellation and conformity rights for consumers in the EU, EEA, and the UK (except where that right has validly ended because you requested and consented to immediate performance at checkout), and rights under Indonesia Law No. 8 of 1999 on Consumer Protection. Where mandatory rights give you broader protection, those rights prevail.',
        },
        products: {
          title: '9. Lifetime Licenses (Separate Desktop & Android)',
          content: '"Lifetime License" means a one-time license with no recurring fees for the major version line of CoreAsia Download Manager current at purchase, including all updates within that line for the SKU purchased: Desktop License (1 macOS + 1 Windows slot) or standalone Android License (1 Android device). Upgrades to a future major version may be offered separately. If we ever discontinue the product, your license continues working on the last released version. The 14-day money-back guarantee applies in full to both SKUs; upon approval, the license and all bound devices are automatically revoked server-side.',
        },
        howTo: {
          title: '10. How to Request',
          content: 'Email us at {email} with your order number / Order Reference and the email you used at purchase. Tell us what went wrong and we will help quickly.',
        },
        processing: {
          title: '11. Processing & Timing',
          content: 'Once approved, refunds are processed via {mor} to your original payment method, with an estimated 5–10 business days after approval; actual timing depends on the payment provider and your issuing bank. Refunds are issued in the original transaction currency. If your payment was converted by your bank or card provider, the amount you receive may differ slightly due to exchange-rate movements or third-party conversion fees, which are outside our control and that of {mor}.',
        },
        dispute: {
          title: '12. Before Filing a Dispute (Chargeback)',
          content: 'For valid purchases, please contact us first at {email} before filing a dispute (chargeback) with your bank; most issues are resolved faster by email. Your statement may reference {mor} (e.g. "{morStatement}"), CoreAsia, or CAD: please recognize this before reporting an unrecognized charge. Contacting us first does not limit your right to raise a dispute with your bank or card provider at any time. Like a refund, a dispute resolved in your favor legally terminates the related license as of that date on the same terms as "Effect of Refund on Your License", and you agree to stop using CAD.',
        },
        mor: {
          title: '13. Merchant of Record',
          content: 'Your purchase is processed by {mor} as Merchant of Record and seller of record. The purchase contract and tax handling (VAT/GST) are legally performed by {mor}; your mandatory consumer rights may be exercised through {mor}. This refund policy supplements and does not override the {mor} Terms of Sale; where they conflict on matters {mor} handles as Merchant of Record, the {mor} Terms of Sale prevail. {company} is responsible for the product, license, and support.',
        },
        integration: {
          title: '14. Governing Law, Integration & Seller Role',
          content: 'This Refund Policy forms part of and is subject to the CAD Terms of Use, and is governed by the laws of the Republic of Indonesia, without diminishing the mandatory consumer rights applicable to you (including EU/UK consumer withdrawal rights and rights under Law No. 8 of 1999). {mor} is the seller of record (Merchant of Record); the seller statutory obligations for refunds, withdrawal, and conformity/warranty are fulfilled through {mor}. The {company} refund policy is an additional good-will policy layered on top of those statutory rights. If there is any conflict regarding refunds between this document and the Terms of Use, this Refund Policy prevails for refund matters. Consequences of breach, indemnification, and dispute resolution are further governed by the Terms of Use (Sections 9 and 15).',
        },
        contact: {
          title: '15. Contact Us',
          content: '{company}. For questions about this policy or to request a refund, contact us at {email}.',
        },
      },
    },
    downloaderFaq: {
      title: 'CoreAsia Download Manager FAQ & Guide',
      description: 'Answers on installing on macOS, Windows 10/11 & Android (Google Play & Direct APK), separate Desktop (1 Mac + 1 Windows) and Android (1 device) licensing, 14-day offline grace, device transfer, browser extensions, and 14-day refund policy.',
      kicker: 'CADM Help Center',
      subtitle: 'Everything you need to know about installing on macOS, Windows, or Android, choosing a Desktop or Android license, or getting support.',
      allCategories: 'All Topics',
      stillNeedHelpTitle: 'Still have a question?',
      stillNeedHelpDesc: 'We reply to support emails within 24 hours on business days.',
      contactCta: 'Email hello@coreasia.id',
      recoverCta: 'Recover License Key',
      categories: [
        {
          id: 'install',
          label: 'Installation & Devices',
          items: [
            {
              q: 'How do I install CoreAsia Download Manager on macOS & Windows?',
              a: 'On macOS, download the .dmg from coreasia.id, drag CoreAsia Download Manager into your Applications folder, and open it. On Windows, download the .exe installer and follow the per-user setup wizard (no admin privileges required).',
            },
            {
              q: 'How do I install CoreAsia Download Manager on Android?',
              a: 'The fastest way is installing directly from the official Google Play Store on Android 8.0+ (arm64-v8a). As an alternate option, you can download the signed Direct APK (CoreAsia-Download-Manager.apk) from coreasia.id, open the file, and enable "Allow install unknown apps" for your browser; the Direct APK build includes a built-in auto-updater that verifies SHA-256 checksums and the APK signing certificate automatically.',
            },
            {
              q: 'Which operating systems and chips are supported?',
              a: 'macOS 14+ on Apple Silicon Macs (M1, M2, M3, M4, M5), Windows 10/11 (64-bit), and Android 8.0+ (arm64-v8a) via Google Play or Direct APK. Intel Macs are not currently supported.',
            },
          ],
        },
        {
          id: 'license',
          label: 'Licensing & Cross-Platform',
          items: [
            {
              q: 'Are Desktop and Android licenses sold separately?',
              a: 'Yes. Desktop and Android licenses are sold separately so you only pay for the platform you use. A Desktop License covers 1 Mac (Apple Silicon) + 1 Windows PC ($29 one-time). A standalone Android License covers 1 Android 8.0+ phone ($12 one-time).',
            },
            {
              q: 'How does the 14-day offline grace period work on Android?',
              a: 'Once activated, the Android app caches your signed license state securely offline so you keep full access for up to 14 days without an internet connection. When you reconnect, the app revalidates automatically in the background.',
            },
            {
              q: 'What does "Lifetime License" include? Are there annual fees?',
              a: 'No subscriptions or annual renewals. You pay once for the current major version line (v2.x), including all minor features and bug-fix updates. Optional upgrades to a future major version may be offered separately.',
            },
            {
              q: 'How does the 5-day Free Trial work?',
              a: 'Download and open the app. Every core feature works immediately for 5 days with no account and no credit card. When the trial ends, enter your license key under Settings → License.',
            },
            {
              q: 'Why must the activation email match my purchase email?',
              a: 'Email verification protects your license if a key is ever exposed. Enter the same email address shown on your Gumroad receipt.',
            },
          ],
        },
        {
          id: 'transfer',
          label: 'Device Transfer & Recovery',
          items: [
            {
              q: 'How do I move my license to a new Mac or Windows PC?',
              a: 'On your old machine, open CoreAsia Download Manager → Settings → License → click "Deactivate this device". Then open the app on your new machine and activate with the same email and key. Self-service transfers are available once every 30 days.',
            },
            {
              q: 'What if my old computer is broken, lost, or wiped?',
              a: 'Email hello@coreasia.id from your purchase email address (include your order number if handy). Once verified, we will release the old device slot server-side.',
            },
            {
              q: 'I lost the email containing my license key. How can I recover it?',
              a: 'Visit our License Recovery guide (/downloader/recover) to retrieve it from your Gumroad Library or contact hello@coreasia.id.',
            },
          ],
        },
        {
          id: 'extension',
          label: 'Browser Extension & Privacy',
          items: [
            {
              q: 'Which browsers are supported by the companion extension?',
              a: 'Google Chrome, Microsoft Edge (and Chromium browsers like Brave) via the Chrome Web Store, plus Mozilla Firefox via Mozilla Add-ons.',
            },
            {
              q: 'Why does the extension request page and cookie permissions? Is my browsing sent to a server?',
              a: 'Never. The extension reads media links on your active tab and (only when a download needs your logged-in session) passes site cookies strictly to your local desktop app at 127.0.0.1:15151. Zero URLs, history, or files ever leave your computer.',
            },
          ],
        },
        {
          id: 'billing',
          label: 'Billing, Refund & Uninstall',
          items: [
            {
              q: 'How does the 14-day money-back guarantee work?',
              a: 'If CADM is not the right fit, email hello@coreasia.id within 14 days of purchase with your order number. We issue a full refund through Gumroad and automatically deactivate the license.',
            },
            {
              q: 'How do I completely uninstall the app?',
              a: 'On macOS: quit the app and move CoreAsia Download Manager from Applications to Trash (optionally remove ~/Library/Application Support/CoreAsia Download Manager). On Windows: open Settings → Apps → Installed apps → CoreAsia Download Manager → Uninstall. On Android: long-press the app icon → App info → Uninstall (files saved in Downloads/CoreAsia remain intact). Remove the companion extension from your desktop browser Extensions menu.',
            },
          ],
        },
        {
          id: 'troubleshooting',
          label: 'Troubleshooting',
          items: [
            {
              q: 'The browser extension says "App not running" even though it is installed.',
              a: 'Make sure the CoreAsia Download Manager desktop app is open (check the macOS menu bar or Windows system tray). If a local firewall restricts loopback 127.0.0.1 port 15151, allow local connections for CoreAsia Download Manager.',
            },
            {
              q: 'Will switching Wi-Fi or turning on a VPN on Windows break my activation?',
              a: 'Starting with v1.9.2, Windows device binding uses a stable system identifier rather than network adapter addresses, so switching Wi-Fi, tethering, or VPNs never triggers false device conflicts.',
            },
          ],
        },
      ],
    },
    downloaderChangelog: {
      title: 'CoreAsia Download Manager Changelog',
      description: 'Official release notes for CoreAsia Download Manager on macOS, Windows 10/11, Android (Google Play & Direct APK), and Chrome/Edge/Firefox extensions: new features, stability fixes, and security updates.',
      kicker: 'Public Changelog',
      subtitle: 'Release history for macOS (Apple Silicon), Windows 10/11, Android 8.0+ (Google Play & Direct APK), and companion browser extensions.',
      downloadCta: 'Download Latest',
      faqCta: 'Read FAQ',
      cadenceNote: 'Android updates install automatically via Google Play Store, while desktop and Direct APK builds notify you in-app (with automatic SHA-256 & APK signature checks on Android). All v2.x updates are included with your Lifetime License.',
    },
    downloaderCheckout: {
      title: 'CoreAsia Download Manager Checkout',
      description: 'Complete your CoreAsia Download Manager Desktop Lifetime License purchase (1 Mac + 1 Windows).',
      kicker: 'License Checkout',
      subtitle: 'Desktop Lifetime License: one-time payment covering 1 Mac (Apple Silicon) + 1 Windows PC.',
      dormantTitle: 'Checkout is available directly on Gumroad',
      dormantDesc: 'This backup checkout page is currently in standby mode. Complete your purchase securely on our primary checkout page.',
      dormantCta: 'Continue to Official Checkout',
      emailLabel: 'Purchase email (used for license delivery & activation)',
      emailPlaceholder: 'you@example.com',
      nameLabel: 'Full name (optional)',
      namePlaceholder: 'Your name',
      payButton: 'Continue to Payment',
      processing: 'Preparing checkout...',
      finishBanner: 'Payment received! Your license key and macOS + Windows download links are sent automatically to your email within 1–2 minutes.',
      errorFallback: 'Backup checkout is temporarily unavailable. Please use our primary checkout button or contact hello@coreasia.id.',
    },
  },
  errors: {
    metaLabel: 'If the issue continues, share this error code with our team: ',
    notFound: {
      title: 'Page Not Found (404)',
      description: 'The page could not be found. Return to the CoreAsia homepage to continue browsing.',
      statusLabel: 'Error 404',
      pageTitle: 'Oops! Page Not Found (404)',
      pageDescription: 'The page you are looking for may have moved or no longer exists.',
      visualTitle: 'Digital route not found',
      visualDescription: 'The page routing map shows a disconnected path. Return home to continue navigation.',
      progressLabel: 'Path Recovery',
      highlights: [
        {
          icon: 'lucide:map-pinned',
          label: 'Node Status',
          value: 'Route endpoint is inactive',
        },
        {
          icon: 'lucide:wifi-off',
          label: 'Connection',
          value: 'Page link is disconnected',
        },
      ],
      backToHome: 'Back to Home',
    },
    serverError: {
      title: 'System Error (500)',
      description: 'There is a temporary system issue. The CoreAsia team is working to restore normal service.',
      statusLabel: 'Error 500',
      pageTitle: 'A System Error Occurred (500)',
      pageDescription: 'There is an issue on our server side. Our technical team is working on it. Please try again shortly.',
      visualTitle: 'System recovery in progress',
      visualDescription: 'Our server cluster is being stabilized and recovery is monitored automatically.',
      progressLabel: 'Recovery Progress',
      highlights: [
        {
          icon: 'lucide:wrench',
          label: 'Maintenance',
          value: 'Service patch is being applied',
        },
        {
          icon: 'lucide:activity',
          label: 'Health Check',
          value: 'Server performance validation is active',
        },
      ],
      reload: 'Reload Page',
      contactSupport: 'Contact Support',
    },
    maintenance: {
      title: 'Maintenance in Progress',
      description: 'CoreAsia is performing system maintenance to improve platform performance.',
      statusLabel: 'Maintenance Mode',
      pageTitle: 'Maintenance in Progress',
      pageDescription: 'We are improving the CoreAsia platform and will be back shortly.',
      visualTitle: 'Platform upgrade in progress',
      visualDescription: 'Infrastructure optimization is running to improve stability and platform speed.',
      progressLabel: 'Upgrade Timeline',
      estimatedCompletion: 'Estimated completion 03.30 WIB',
    },
  },
  components: {
    brand: {
      tagline: 'Strategic Technology Partner',
    },
    header: {
      ctaText: 'Consult',
      responseTime: 'Team response',
      businessHours: 'Monday - Friday, 09.00 - 17.00 WIB',
    },
    themeToggle: {
      label: 'Theme',
      light: 'Light',
      dark: 'Dark',
      switchToLight: 'Enable light mode',
      switchToDark: 'Enable dark mode',
    },
    backToTop: {
      ariaLabel: 'Back to top',
    },
    whatsappFloat: {
      ariaLabel: 'Chat on WhatsApp with the CoreAsia team',
      tooltip: 'WhatsApp chat',
      message:
        'Hello CoreAsia, I am visiting coreasia.id. I would like to discuss which product or service fits my business.',
    },
    footer: {
      description:
        'CoreAsia builds digital products and strategic engagement models for organizations that want faster launch cycles, cleaner scaling, and stronger monetization.',
      links: {
        products: 'Products',
        partnerships: 'Engagement Models',
        contact: 'Contact',
        services: 'Services',
        terms: 'Terms',
      },
      productLinks: [
        { label: 'Pantau', to: '/products/pantau' },
        { label: 'Build by CoreAsia', to: '/products/build' },
        { label: 'LeadKu', to: '/products/leadku' },
        { label: 'Articles & Insights', to: '/artikel' },
      ],
      partnershipLinks: [
        { label: 'SaaS Subscription', to: '/pricing' },
        { label: 'Venture Partnership', to: '/solutions/venture' },
        { label: 'Enterprise Custom', to: '/contact?subject=enterprise' },
      ],
      serviceLinks: [
        { label: 'Website Development', to: '/layanan/jasa-pembuatan-website' },
        { label: 'Web Monitoring Dashboard', to: '/layanan/web-monitoring-dashboard' },
        { label: 'Web App Development', to: '/layanan/jasa-pembuatan-aplikasi-web' },
        { label: 'Safety Reporting System', to: '/layanan/sistem-pelaporan-k3' },
        { label: 'Clinic Information System', to: '/layanan/sistem-informasi-klinik' },
        { label: 'Transaction Management System', to: '/layanan/sistem-manajemen-transaksi' },
      ],
    },
    liveTicker: {
      stats: [
        {
          label: 'Certificates Processed',
          value: '1.2M+',
          icon: 'lucide:file-check',
        },
        {
          label: 'Platform Uptime',
          value: '99.99%',
          icon: 'lucide:server',
        },
        {
          label: 'Institution Partners',
          value: '500+',
          icon: 'lucide:building',
        },
        {
          label: 'Active Users',
          value: '50k+',
          icon: 'lucide:users',
        },
      ],
    },
  },
  seo: {
    defaultTitle: 'CoreAsia Technology - Strategic Technology Partner',
    defaultDescription:
      'A digital product ecosystem and strategic technology partner for certification, web monitoring, CRM, and growth models built around SaaS and venture collaboration.',
  },
})

export default EN_CONTENT
