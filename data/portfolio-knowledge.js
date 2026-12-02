export const portfolioKnowledge = {
  profile: {
    name: 'Banda Jairaj',
    role: 'Final-year ECE Student focused on Embedded Firmware',
    objective: 'Final-year ECE student focused on embedded firmware. Designed and built a quadcopter flight controller end to end (schematic, PCB, firmware) and wrote bare-metal STM32 drivers at register level. Comfortable debugging C/C++ and Python from hardware to application layer. Seeking an entry-level embedded/firmware role.',
    summary: 'Final-year ECE student with hands-on experience in bare-metal STM32 drivers, quadcopter PCB/firmware bring-up, ESP32 IoT systems, and self-hosted Python/Termux systems on Motorola Moto G 5G.',
    education: [
      { degree: 'B.Tech, ECE', institution: 'Keshav Memorial College of Engineering (JNTUH), Hyderabad', cgpa: '6.05', year: 'Expected 2027' },
      { degree: 'Intermediate, MPC', institution: 'Narayana Junior College, Hyderabad', percentage: '85%', year: 'Passed out 2023' },
      { degree: 'Schooling, ICSE', institution: 'Sri Sai Public School, Habsiguda, Hyderabad', percentage: '80%', year: 'Passed out 2021' }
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
    languages: ['Embedded C', 'C++', 'Python'],
    embeddedPlatforms: ['ESP32', 'ESP8266', 'STM32 (BlackPill F411CEU6)', 'Arduino', 'Sensor Interfacing', 'PCB Design & Bringup'],
    iotAndSoftware: ['MQTT / HTTP', 'Blynk', 'ThingSpeak', 'Node.js / Express', 'Flask / Waitress', 'SQLite', 'Telegram Bot API', 'Google Gemini API', 'Cloudflare Quick Tunnel'],
    other: ['ROS 2 (in progress)', 'Termux Linux on Android (Moto G 5G)']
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
      id: 'quadcopter-flight-controller',
      title: 'Quadcopter Flight Controller',
      category: 'Personal Project',
      tech: ['Embedded Firmware', 'PCB Design', 'STM32', 'C/C++', 'IMU'],
      highlights: [
        'Sole developer across schematic, PCB, and firmware bring-up for a quadcopter flight controller; tested firmware behaviour on the physical hardware.'
      ],
      detail: {
        overview: 'Designed and built a custom quadcopter flight controller end to end—covering KiCad schematic capture, custom PCB layout, hardware bring-up, IMU sensor integration, and stabilization firmware.',
        solution: 'Created custom flight controller PCB, calibrated IMU readings, implemented real-time PID attitude control loops, and validated PWM ESC outputs on bench hardware.',
        hardware: ['STM32 MCU', 'IMU Sensor (Accelerometer/Gyroscope)', 'Custom KiCad PCB', 'ESCs & Brushless Motors'],
        software: ['Embedded C/C++', 'PID Control Loop', 'I2C/SPI Drivers', 'PWM Output Generation'],
        challenges: 'Managing sensor noise, mechanical vibrations affecting IMU readings, and debugging hardware bring-up issues on custom silicon.',
        results: 'Successfully verified custom PCB power rails, sensor communication, and stable flight-control firmware execution on physical hardware.'
      }
    },
    {
      id: 'stm32-baremetal-drivers',
      title: 'STM32 Bare-Metal GPIO & Button Input Drivers',
      category: 'Personal Project',
      tech: ['STM32F411', 'Embedded C', 'Bare-Metal', 'Registers'],
      highlights: [
        'Wrote LED-blink and button-input drivers for the STM32F411 (BlackPill) using direct register manipulation only, with no HAL or CMSIS.',
        'Verified peripheral behaviour against the reference manual register map.'
      ],
      detail: {
        overview: 'Developed bare-metal GPIO output and button input drivers for STM32F411CEU6 (BlackPill) using direct memory-mapped register manipulation without HAL or CMSIS abstractions.',
        solution: 'Configured RCC AHB1ENR clock gating and GPIOx MODER, OTYPER, PUPDR, IDR, and ODR/BSRR registers directly via bitwise operations in Embedded C.',
        hardware: ['STM32F411CEU6 BlackPill', 'ST-Link V2 Programmer', 'Onboard LED & Push Button'],
        software: ['Embedded C', 'Bare-Metal Register Map', 'STM32CubeIDE / GCC ARM'],
        challenges: 'Tracking exact reference-manual register offsets, bitfield positions, and handling contact bounce without high-level HAL abstractions.',
        results: 'Zero-overhead GPIO and debounced input drivers verified directly on the STM32F411 hardware.'
      }
    },
    {
      id: 'esp32-rc-car',
      title: 'ESP32-Based RC Car (Motor Control System)',
      category: 'Personal Project',
      tech: ['ESP32', 'C++', 'Blynk', 'PWM', 'Motor Drivers'],
      highlights: [
        'Implemented PWM-based DC motor control using TB6612FNG/DRV8833 drivers with Blynk remote control; debugged driver and timing issues through incremental functional testing.'
      ],
      detail: {
        overview: 'Built a Wi-Fi controlled RC car powered by ESP32 using PWM speed control and dual H-bridge motor drivers (TB6612FNG / DRV8833).',
        solution: 'Designed modular PWM control channels for differential drive steering and paired with Blynk mobile telemetry controls.',
        hardware: ['ESP32 DevKit', 'TB6612FNG / DRV8833 Motor Drivers', 'DC Geared Motors', 'Li-ion Battery Pack'],
        software: ['Embedded C++', 'ESP32 LEDC PWM', 'Blynk IoT App'],
        challenges: 'Debugging brownout resets under motor stall currents and eliminating timing jitter between Wi-Fi callbacks and PWM updates.',
        results: 'Responsive Wi-Fi remote driving with smooth variable-speed PWM control.'
      }
    },
    {
      id: 'iot-weather-station',
      title: 'IoT Weather Station & Cloud Dashboard',
      category: 'Industrial Training Project',
      tech: ['ESP32', 'DHT22', 'ThingSpeak', 'MATLAB'],
      highlights: [
        'Built DHT22 sensing with Wi-Fi upload to a ThingSpeak dashboard and threshold-based email alerts; analysed the logged data in MATLAB.'
      ],
      detail: {
        overview: 'Engineered an ESP32 + DHT22 environmental monitor logging temperature and humidity to ThingSpeak with threshold email alerts and MATLAB trend analysis.',
        solution: 'Built a periodic HTTP client on ESP32 pushing telemetry to ThingSpeak channels alongside automated alert triggers and MATLAB visualizations.',
        hardware: ['ESP32', 'DHT22 Temperature & Humidity Sensor'],
        software: ['C++ (Arduino Core)', 'ThingSpeak API', 'MATLAB'],
        challenges: 'Handling DHT22 read checksum errors and temporary Wi-Fi dropouts without stalling telemetry intervals.',
        results: 'Continuous cloud logging, real-time alerts on threshold breaches, and MATLAB trend plots.'
      }
    },
    {
      id: 'ultrasonic-radar-system',
      title: 'Ultrasonic Radar System',
      category: 'College Project',
      tech: ['ESP32', 'C++', 'Ultrasonic Sensor', 'Servo Motor', 'Processing'],
      highlights: [
        'Built a servo-driven ultrasonic radar sweep, debugging sensor-noise and timing issues to produce a reliable distance-vs-angle scan.'
      ],
      detail: {
        overview: 'Developed an obstacle-scanning radar using an HC-SR04 ultrasonic sensor mounted on a sweeping SG90 servo driven by ESP32.',
        solution: 'Synchronized servo angle stepping with filtered ultrasonic echo pulse timing and streamed angle-distance pairs to a radar sweep visualizer.',
        hardware: ['ESP32', 'HC-SR04 Ultrasonic Sensor', 'SG90 Servo Motor'],
        software: ['C++', 'Processing IDE', 'Serial Telemetry'],
        challenges: 'Filtering spurious multipath ultrasonic echoes and preventing servo jitter during fast sweeps.',
        results: 'Accurate real-time 180-degree distance-vs-angle obstacle visualization.'
      }
    },
    {
      id: 'esp32-home-automation',
      title: 'ESP32 Home Automation System',
      category: 'College Project',
      tech: ['ESP32', 'Blynk', 'IoT'],
      highlights: [
        'Developed remote monitoring and control through the Blynk app; tested connectivity and command reliability over Wi-Fi.'
      ],
      detail: {
        overview: 'Created a Wi-Fi home automation controller on ESP32 enabling remote appliance switching and status monitoring through Blynk.',
        solution: 'Interfaced opto-isolated relay modules with ESP32 GPIOs and synchronized state changes bi-directionally with Blynk virtual pins.',
        hardware: ['ESP32', '4-Channel Relay Module'],
        software: ['Embedded C++', 'Blynk Cloud', 'Wi-Fi TCP/IP'],
        challenges: 'Handling network dropouts gracefully without unintended relay toggles during Wi-Fi reconnect.',
        results: 'Verified reliable remote switching and live state feedback over Wi-Fi.'
      }
    },
    {
      id: 'bunny-assistant-server',
      title: 'BUNNY — Personal Assistant Server',
      category: 'Personal Project',
      tech: ['Motorola Moto G 5G', 'Python', 'Termux', 'SQLite', 'Telegram Bot API'],
      highlights: [
        'Converted a Motorola Moto G 5G Android phone into a lightweight always-on server using Termux, Python, and SQLite, later evolved into My Cloud.',
        'Built an automated job-search pipeline with scheduled searches, scoring and filtering of listings, and delivery through a Telegram bot.'
      ],
      detail: {
        overview: 'Repurposed a Motorola Moto G 5G into an always-on Termux Linux server running Python automation pipelines, SQLite deduplication, and Telegram Bot delivery (and later expanded to host My Cloud).',
        solution: 'Combined Termux Linux daemons, SQLite state tracking, cron-scheduled job scraping/scoring, and Telegram Bot API alerts with zero cloud VM fees.',
        hardware: ['Motorola Moto G 5G (Termux Environment)', 'USB Power Supply'],
        software: ['Python 3', 'Termux Linux', 'SQLite', 'Telegram Bot API', 'REST APIs'],
        challenges: 'Managing Android OS battery optimization and background process killing to maintain 24/7 uptime on the Moto G 5G.',
        results: 'Low-footprint 24/7 phone server running automated pipelines and Telegram alerts at zero hosting cost.'
      }
    },
    {
      id: 'naradh-ai-task-router',
      title: 'NARADH — Personal AI Task Router',
      category: 'Full-Stack Web App',
      tech: ['Node.js/Express', 'SQLite', 'Google Gemini API'],
      highlights: [
        'Built a full-stack app that analyses a prompt and routes it to the most suitable of 8 AI platforms, using the Gemini API for intent classification.'
      ],
      detail: {
        overview: 'Built a full-stack web application that classifies incoming user prompts via Google Gemini API and routes each query to the best-suited of 8 AI platforms.',
        solution: 'Implemented a Node.js/Express API with structured Gemini intent-classification prompts and SQLite logging.',
        hardware: ['Host PC / Web Server'],
        software: ['Node.js', 'Express.js', 'Google Gemini API', 'SQLite', 'HTML/CSS/JS'],
        challenges: 'Designing structured classification prompts so Gemini consistently outputs valid intent categories.',
        results: 'Accurate intent classification and automated routing across 8 AI platforms.'
      }
    }
  ],
  certifications: [
    { name: 'JIJNASA National Certificate' },
    { name: 'Aigen Labs Certification' },
    { name: 'Outskill Certification' },
    { name: 'KMCE Certification' }
  ],
  recruiterHints: {
    whyHire: 'He demonstrates end-to-end embedded firmware engineering, register-level STM32 programming, PCB bring-up, and real hardware testing.',
    bestFitRoles: ['Embedded Firmware Engineer', 'Embedded Systems Engineer', 'Microcontroller Developer', 'IoT Systems Engineer']
  }
};
