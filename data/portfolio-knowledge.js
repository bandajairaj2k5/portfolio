export const portfolioKnowledge = {
  profile: {
    name: 'Banda Jairaj',
    role: 'Electronics & Communication Engineering Student | Embedded Systems • Firmware • IoT • Robotics',
    objective: 'ECE student graduating in 2027 with hands-on project experience in embedded firmware, microcontroller-based systems, IoT and robotics. Built and tested projects on ESP32, ESP8266, STM32 and Arduino, including register-level bare-metal drivers. Completed an industrial training program in Robotics and AI (2026). Seeking roles in embedded software, firmware validation, test engineering or related electronics work.',
    summary: 'ECE student graduating in 2027 with hands-on experience in bare-metal STM32 drivers, quadcopter PCB/firmware bring-up, ESP32/ESP8266 IoT systems, Robotics & AI industrial training (2026), and self-hosted Python/Termux systems.',
    education: [
      { degree: 'B.Tech, Electronics & Communication Engineering', institution: 'Keshav Memorial College of Engineering (JNTUH), Hyderabad', year: 'Expected 2027' },
      { degree: 'Intermediate (MPC)', institution: 'Narayana Junior College, Hyderabad', year: '2023' },
      { degree: 'ICSE', institution: 'Sri Sai Public School, Habsiguda, Hyderabad', year: '2021' }
    ],
    contact: {
      email: 'bandajairaj2k5@gmail.com',
      phone: '+91 76808 36062',
      location: 'Hyderabad, India',
      linkedin: 'https://linkedin.com/in/banda-jairaj-b38b1527a',
      github: 'https://github.com/bandajairaj2k5',
      website: 'https://bandajairaj2k5.github.io/portfolio',
      resume: 'assets/resume/Banda_Jairaj_Resume.pdf'
    }
  },
  skills: {
    languages: ['Embedded C (basics)', 'Python', 'Assembly (basic, STM32)'],
    embeddedPlatforms: ['ESP32', 'ESP8266', 'STM32F411 (BlackPill)', 'Arduino'],
    testingAndDebug: ['Bare-metal register-level debugging', 'Functional testing', 'Git/GitHub', 'Build/test scripting'],
    iotAndInterfaces: ['Blynk', 'ThingSpeak', 'SinricPro', 'DHT22', 'Ultrasonic sensors', 'Motor drivers (TB6612FNG, DRV8833)', 'Wi-Fi'],
    softwareAndAi: ['Python', 'Flask', 'Termux', 'Telegram Bot API', 'Gemini API', 'Groq API'],
    other: ['ROS 2 (in progress)', 'FreeRTOS basics', 'CAN bus fundamentals', 'Sensor interfacing']
  },
  myCloud: {
    id: 'my-cloud',
    title: 'My Cloud — Personal Media & Music Server (Moto G 5G)',
    category: 'Self-Hosted Personal Cloud',
    device: 'Motorola Moto G 5G (Termux Linux)',
    tech: ['Motorola Moto G 5G', 'Termux', 'Python', 'Flask', 'Waitress', 'SQLite', 'Cloudflare Quick Tunnel', 'GitHub Pages'],
    highlights: [
      'Hosts personal Photos, Videos, and Music directly on a Motorola Moto G 5G running Termux + Flask + Waitress + SQLite.',
      'Uses Cloudflare Quick Tunnel to expose the phone API securely without router port-forwarding, publishing active tunnel URLs to the cloud-state branch on GitHub.',
      'Portfolio /cloud/ frontend discovers the active tunnel from cloud.json, verifies /healthz, authenticates via Bearer tokens, and streams media using 5-minute signed media tickets.'
    ],
    detail: {
      overview: 'My Cloud turns a Motorola Moto G 5G running Termux into a private personal cloud for Music, Photos, and Videos while keeping the static frontend inside the GitHub Pages portfolio (/cloud/).',
      solution: 'On the phone, tunnel.sh starts cloudflared, checks /healthz, and pushes the active trycloudflare URL to the orphan cloud-state branch. The static portfolio reads cloud.json, verifies /healthz, logs in via /api/auth/token-login for Bearer auth, and exchanges tickets for <img>/<video>/<audio> streaming.',
      hardware: ['Motorola Moto G 5G (Android + Termux)'],
      software: ['Python 3', 'Flask', 'Waitress', 'SQLite', 'FFmpeg', 'Cloudflare Quick Tunnel', 'yt-dlp', 'HTML/CSS/ES Modules'],
      challenges: 'Handling ephemeral trycloudflare hostnames, strict CORS between GitHub Pages and the phone, Android background wake/battery limits, and resumable chunked uploads on mobile connections.',
      results: 'Zero third-party cloud storage fees—files stay on the Moto G 5G with chunked uploads, dual WebP thumbnails, RFC 7233 byte-range video/audio streaming, folders/albums, and 30-day soft trash.'
    }
  },
  projects: [
    {
      id: 'stm32-baremetal-drivers',
      title: 'STM32 Bare-Metal GPIO & Button Input Drivers',
      category: 'Embedded Systems',
      tech: ['STM32F411 (BlackPill)', 'C', 'Assembly'],
      highlights: [
        'Wrote bare-metal LED-blink and button-input drivers using direct register manipulation, without HAL or CMSIS.',
        'Verified peripheral behaviour against the reference-manual register map and debugged GPIO configuration at register level.'
      ],
      detail: {
        overview: 'Developed bare-metal LED-blink and button-input drivers for STM32F411 (BlackPill) using direct register manipulation without HAL or CMSIS.',
        solution: 'Configured RCC clock gating and GPIOx registers directly via bitwise operations in Embedded C and basic STM32 Assembly, verifying behaviour against the reference-manual register map.',
        hardware: ['STM32F411 (BlackPill)', 'Onboard LED & Push Button', 'ST-Link V2'],
        software: ['Embedded C', 'STM32 Assembly', 'Bare-Metal Register Map'],
        challenges: 'Tracking exact reference-manual register offsets, bitfield positions, and debugging GPIO configuration at register level without HAL abstractions.',
        results: 'Zero-overhead GPIO output and button-input drivers verified directly on STM32F411 hardware.'
      }
    },
    {
      id: 'quadcopter-flight-controller',
      title: 'Quadcopter Flight Controller',
      category: 'Embedded Firmware & PCB',
      tech: ['Embedded Firmware', 'PCB'],
      highlights: [
        'Worked across schematic design, PCB development and firmware bring-up for a flight-controller project.',
        'Tested and validated firmware behaviour on hardware.'
      ],
      detail: {
        overview: 'Worked across schematic design, PCB development, and firmware bring-up for a custom quadcopter flight-controller project.',
        solution: 'Designed the schematic and PCB, brought up the board, and wrote and validated flight-controller firmware behaviour on physical hardware.',
        hardware: ['STM32 MCU', 'IMU Sensor', 'Custom PCB', 'ESCs & Brushless Motors'],
        software: ['Embedded Firmware', 'Embedded C', 'PWM / Sensor Interfacing'],
        challenges: 'Bringing up custom PCB hardware, managing sensor noise, and validating firmware behaviour on physical hardware.',
        results: 'Verified PCB bring-up and validated firmware behaviour on hardware.'
      }
    },
    {
      id: 'esp32-rc-car',
      title: 'ESP32 RC Car – Motor Control System',
      category: 'Embedded & Motor Control',
      tech: ['ESP32', 'TB6612FNG / DRV8833'],
      highlights: [
        'Implemented PWM-based DC motor control and tuned PWM timing for stable, responsive movement.',
        'Debugged motor-driver interfacing through incremental functional testing.'
      ],
      detail: {
        overview: 'Built an ESP32-based RC car with PWM-based DC motor control using TB6612FNG and DRV8833 motor drivers.',
        solution: 'Implemented PWM motor control channels, tuned PWM timing for stable movement, and debugged motor-driver interfacing via incremental functional testing.',
        hardware: ['ESP32', 'TB6612FNG / DRV8833 Motor Drivers', 'DC Motors', 'Li-ion Battery'],
        software: ['Embedded C / C++', 'ESP32 PWM', 'Functional Testing'],
        challenges: 'Eliminating motor-driver interfacing issues and tuning PWM timing for smooth, responsive movement.',
        results: 'Stable, responsive PWM motor control verified through incremental functional testing.'
      }
    },
    {
      id: 'ultrasonic-radar-system',
      title: 'Ultrasonic Radar System',
      category: 'Embedded & Sensors',
      tech: ['ESP32', 'Ultrasonic Sensor', 'Servo'],
      highlights: [
        'Built a servo-driven ultrasonic scanner that sweeps the surrounding area and produces a distance-versus-angle scan.',
        'Resolved sensor noise and timing issues during bring-up.'
      ],
      detail: {
        overview: 'Built a servo-driven ultrasonic scanner on ESP32 that sweeps the surrounding area and produces a distance-versus-angle scan.',
        solution: 'Synchronized servo angular sweeps with ultrasonic echo pulse timing and filtered noisy readings during bring-up.',
        hardware: ['ESP32', 'Ultrasonic Sensor', 'Servo Motor'],
        software: ['Embedded C / C++', 'Pulse Timing', 'Servo Control'],
        challenges: 'Resolving sensor noise and timing issues during hardware bring-up.',
        results: 'Reliable distance-versus-angle ultrasonic sweep scan.'
      }
    },
    {
      id: 'esp32-home-automation',
      title: 'ESP32 Home Automation System',
      category: 'IoT',
      tech: ['ESP32', 'Blynk', 'IoT'],
      highlights: [
        'Developed a Wi-Fi home-automation setup with remote monitoring and control through the Blynk app.',
        'Tested device connectivity and remote-control reliability over Wi-Fi.'
      ],
      detail: {
        overview: 'Developed a Wi-Fi home-automation setup on ESP32 with remote monitoring and appliance control through the Blynk app.',
        solution: 'Interfaced relays with ESP32 GPIOs, connected to Blynk over Wi-Fi, and tested device connectivity and remote-control reliability.',
        hardware: ['ESP32', 'Relay Module'],
        software: ['Embedded C / C++', 'Blynk', 'Wi-Fi'],
        challenges: 'Ensuring reliable Wi-Fi connectivity and consistent remote-control state synchronization.',
        results: 'Verified remote monitoring and control reliability over Wi-Fi.'
      }
    },
    {
      id: 'esp8266-voice-home-automation',
      title: 'ESP8266 Voice-Controlled Home Automation',
      category: 'IoT & Voice Control',
      tech: ['ESP8266', 'SinricPro', 'Google Assistant', 'Alexa'],
      highlights: [
        'Integrated ESP8266-based appliance control with SinricPro, enabling voice control through Google Assistant and Amazon Alexa.'
      ],
      detail: {
        overview: 'Built an ESP8266-based appliance control system integrated with SinricPro for hands-free voice control via Google Assistant and Amazon Alexa.',
        solution: 'Configured SinricPro cloud callbacks on ESP8266 over Wi-Fi to switch appliance relays reliably from Google Assistant and Alexa voice commands.',
        hardware: ['ESP8266', 'Relay Module'],
        software: ['Embedded C / C++', 'SinricPro', 'Google Assistant', 'Amazon Alexa'],
        challenges: 'Maintaining low-latency cloud command handling and reliable Wi-Fi reconnection on ESP8266.',
        results: 'Responsive voice-controlled appliance switching through both Google Assistant and Amazon Alexa.'
      }
    },
    {
      id: 'iot-weather-station',
      title: 'IoT Weather Station',
      category: 'IoT',
      tech: ['ESP32', 'DHT22', 'ThingSpeak'],
      repo: 'https://github.com/bandajairaj2k5/IoT-Weather-Station-ESP32-ThingSpeak',
      highlights: [
        'Interfaced a DHT22 sensor with ESP32 to collect temperature and humidity readings and publish them to ThingSpeak.',
        'Repository: github.com/bandajairaj2k5/IoT-Weather-Station-ESP32-ThingSpeak'
      ],
      detail: {
        overview: 'Interfaced a DHT22 sensor with ESP32 to collect temperature and humidity readings and publish them to ThingSpeak.',
        solution: 'Implemented periodic DHT22 sampling on ESP32 and HTTP telemetry uploads to ThingSpeak.',
        hardware: ['ESP32', 'DHT22 Sensor'],
        software: ['Embedded C / C++', 'ThingSpeak API', 'Wi-Fi'],
        challenges: 'Handling DHT22 read timing and temporary Wi-Fi dropouts without stalling telemetry.',
        results: 'Reliable temperature and humidity logging on ThingSpeak (github.com/bandajairaj2k5/IoT-Weather-Station-ESP32-ThingSpeak).'
      }
    },
    {
      id: 'bunny-assistant-server',
      title: 'BUNNY – Personal Assistant Server',
      category: 'Software & Automation',
      tech: ['Python', 'Termux', 'Telegram Bot API'],
      highlights: [
        'Converted an Android phone into a lightweight always-on personal server using Termux and Python.',
        'Built scheduling, monitoring and notification services with persistent state tracking and automatic restart/recovery.',
        'Added a Telegram bot interface for remote commands.'
      ],
      detail: {
        overview: 'Converted an Android phone into a lightweight always-on personal server using Termux and Python, with scheduling, monitoring, notification services, and a Telegram bot interface.',
        solution: 'Combined Termux Linux daemons, persistent state tracking, automatic restart/recovery, and Telegram Bot API remote commands.',
        hardware: ['Android Phone (Termux)'],
        software: ['Python', 'Termux', 'Telegram Bot API'],
        challenges: 'Ensuring always-on reliability, persistent state tracking, and automatic restart/recovery on Android.',
        results: 'Lightweight always-on personal server with scheduling, monitoring, and Telegram remote control.'
      }
    },
    {
      id: 'personal-mobile-media-server',
      title: 'Personal Mobile Media Server',
      category: 'Software & Self-Hosted',
      tech: ['Android', 'Termux', 'Python', 'Flask'],
      highlights: [
        'Set up a Flask-based media server on an Android phone, with media served from phone storage.',
        'Created a separate music-app service and worked with local-network access and ADB port forwarding.'
      ],
      detail: {
        overview: 'Set up a Flask-based media server on an Android phone in Termux, serving media from phone storage alongside a dedicated music-app service.',
        solution: 'Built Flask endpoints for local media streaming, added a separate music-app service, and configured local-network access and ADB port forwarding.',
        hardware: ['Android Phone (Termux)'],
        software: ['Python', 'Flask', 'Termux', 'ADB Port Forwarding'],
        challenges: 'Serving media reliably from Android storage over local-network access and ADB port forwarding.',
        results: 'Self-hosted mobile media and music server running directly on Android.'
      }
    },
    {
      id: 'ai-industrial-chatbot',
      title: 'AI Industrial Chatbot – PDF Knowledge Retrieval',
      category: 'AI & Retrieval',
      tech: ['Python', 'Groq API'],
      highlights: [
        'Built a retrieval-augmented question-answering prototype over six industrial PDFs, split into 619 text chunks.',
        'Connected semantic retrieval to a Groq-hosted Qwen model to generate answers grounded in the indexed documents.'
      ],
      detail: {
        overview: 'Built a retrieval-augmented question-answering prototype over six industrial PDFs split into 619 text chunks, connected to a Groq-hosted Qwen model.',
        solution: 'Indexed six industrial PDFs into 619 text chunks with semantic retrieval and grounded Qwen generation via Groq API.',
        hardware: ['Host PC'],
        software: ['Python', 'Groq API (Qwen)', 'Semantic Retrieval / RAG'],
        challenges: 'Chunking industrial PDFs cleanly (619 chunks) and grounding answers strictly in retrieved context.',
        results: 'Working RAG question-answering prototype grounded in six indexed industrial documents.'
      }
    },
    {
      id: 'naradh-ai-task-router',
      title: 'NARADH – Personal AI Task Router',
      category: 'Full-Stack Web App',
      tech: ['Full-Stack Web App', 'Node.js', 'Express', 'Gemini API'],
      highlights: [
        'Built a web app that classifies a user’s prompt and routes it to a suitable AI platform among eight supported platforms.',
        'Implemented server-side Google OAuth verification and HttpOnly/SameSite session cookies; kept API keys on the server.',
        'Manually tested authentication, routing and handoff flows end-to-end.'
      ],
      detail: {
        overview: 'Built a full-stack web app that classifies a user’s prompt via Gemini API and routes it to the most suitable of eight supported AI platforms.',
        solution: 'Implemented Node.js/Express backend routing, server-side Google OAuth verification, HttpOnly/SameSite session cookies, and server-side API key management.',
        hardware: ['Host PC / Web Server'],
        software: ['Node.js', 'Express', 'Gemini API', 'Google OAuth', 'HttpOnly/SameSite Cookies'],
        challenges: 'Securing OAuth and session cookies cleanly while keeping API keys on the server and testing handoff flows end-to-end.',
        results: 'Verified authentication, prompt classification, routing, and handoff flows across eight AI platforms.'
      }
    },
    {
      id: 'archie-portfolio-assistant',
      title: 'ARCHIE – Portfolio AI Assistant',
      category: 'AI & Web Front-End',
      tech: ['Gemini API', 'Web Front-End'],
      highlights: [
        'Integrated a Gemini-backed AI assistant into the personal portfolio and designed a holographic-style interface.'
      ],
      detail: {
        overview: 'Integrated ARCHIE, a Gemini-backed AI assistant, into the personal portfolio with a holographic-style interactive interface and static fallback support.',
        solution: 'Connected a serverless Gemini API chat endpoint (/api/chat) to structured portfolio knowledge with context-aware follow-up handling and a holographic UI.',
        hardware: ['Web Browser / Serverless API'],
        software: ['Gemini API', 'HTML / CSS / JavaScript', 'Node.js Serverless'],
        challenges: 'Designing an engaging holographic UI and maintaining accurate, grounded answers with graceful fallback when static-hosted.',
        results: 'Interactive portfolio assistant capable of answering recruiter questions about projects, skills, and background.'
      }
    }
  ],
  training: [
    {
      title: 'Robotics and Artificial Intelligence – Industrial Training Program (ROBO AI)',
      org: 'My Equation',
      period: '7 Jul 2026 – 30 Sep 2026',
      details: 'Certificate of Appreciation; completed industrial projects; letter of endorsement issued 20 Nov 2026'
    }
  ],
  certifications: [
    { name: 'Robotics and Artificial Intelligence – Industrial Training Program (ROBO AI), My Equation (7 Jul 2026 – 30 Sep 2026)' },
    { name: 'JIJNASA National Certificate' },
    { name: 'Aigen Labs Certification' },
    { name: 'Outskill Certification' },
    { name: 'KMCE Certification' }
  ],
  recruiterHints: {
    whyHire: 'ECE student graduating in 2027 with hands-on experience in bare-metal STM32 register-level drivers, quadcopter PCB/firmware bring-up, ESP32/ESP8266 IoT systems, Robotics & AI industrial training (2026), and Python/AI tooling.',
    bestFitRoles: ['Embedded Software Engineer', 'Firmware Validation Engineer', 'Test Engineer', 'Embedded Systems / IoT Engineer']
  }
};
