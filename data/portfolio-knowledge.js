export const portfolioKnowledge = {
  profile: {
    name: 'Banda Jairaj',
    role: 'Electronics & Communication Engineering Student | Embedded Systems • Firmware • IoT • Robotics',
    objective: 'Final-year ECE student (2027) with project experience in embedded firmware, microcontroller systems, IoT and robotics using ESP32, ESP8266, STM32, Arduino, C/C++ and Python. Seeking internship or entry-level roles in embedded systems.',
    summary: 'Final-year ECE student (2027) with hands-on experience in UAV flight controller PCB/firmware bring-up, self-hosted edge media cloud, ESP32/ESP8266 IoT systems, bare-metal STM32 GPIO drivers, and Robotics & AI industrial training (2026).',
    education: [
      { degree: 'B.Tech, Electronics & Communication Engineering', institution: 'Keshav Memorial College of Engineering (JNTUH), Hyderabad', year: 'Expected 2027', cgpa: '6.05' },
      { degree: 'Intermediate (MPC)', institution: 'Narayana Junior College, Hyderabad', year: '2023', score: '85%' },
      { degree: 'ICSE', institution: 'Sri Sai Public School, Habsiguda, Hyderabad', year: '2021', score: '80%' }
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
    languages: ['Embedded C (basics)', 'C++', 'Python'],
    embeddedPlatforms: ['ESP32', 'ESP8266', 'STM32F411 (BlackPill)', 'Arduino'],
    testingAndDebug: ['Bare-metal register-level debugging', 'Functional testing', 'Git/GitHub'],
    iotAndInterfaces: ['Blynk', 'SinricPro', 'ThingSpeak', 'DHT22', 'Ultrasonic sensors', 'Motor drivers'],
    softwareAndAi: ['Flask', 'Termux', 'Gemini API'],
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
      id: 'uav-flight-controller',
      title: 'UAV Flight Controller: PCB & Embedded Firmware',
      category: 'Personal Project',
      tech: ['Embedded firmware', 'PCB design'],
      highlights: [
        'A flight controller: the board that reads a drone’s motion and drives its motors.',
        'Worked on the schematic, PCB and firmware bring-up, then tested the firmware on hardware.'
      ],
      detail: {
        overview: 'A flight controller: the board that reads a drone’s motion and drives its motors.',
        solution: 'Worked on the schematic, PCB and firmware bring-up, then tested the firmware on hardware.',
        hardware: ['Flight Controller PCB', 'Motion / IMU Sensors', 'Motors / ESCs'],
        software: ['Embedded firmware', 'PCB design'],
        challenges: 'Coordinating schematic design, PCB bring-up, and firmware testing on physical hardware.',
        results: 'Tested the flight-controller firmware on hardware.'
      }
    },
    {
      id: 'self-hosted-edge-media-cloud',
      title: 'Self-Hosted Edge Media Cloud',
      category: 'Personal Project',
      tech: ['Android', 'Termux', 'Python', 'Flask', 'Cloudflare'],
      highlights: [
        'A private cloud for music, photos and videos that runs on an old Android phone.',
        'Built a Flask server in Termux with resumable uploads and media streaming, linked via Cloudflare.'
      ],
      detail: {
        overview: 'A private cloud for music, photos and videos that runs on an old Android phone.',
        solution: 'Built a Flask server in Termux with resumable uploads and media streaming, linked via Cloudflare.',
        hardware: ['Android phone'],
        software: ['Termux', 'Python', 'Flask', 'Cloudflare'],
        challenges: 'Handling resumable uploads, media streaming, and remote access via Cloudflare on an old Android phone.',
        results: 'Private cloud for music, photos and videos running on Android with resumable uploads and streaming.'
      }
    },
    {
      id: 'iot-smart-home-automation',
      title: 'IoT Smart Home Automation with Voice Control',
      category: 'Personal Project',
      tech: ['ESP32', 'ESP8266', 'Blynk', 'SinricPro', 'Google Assistant', 'Alexa'],
      highlights: [
        'Switches home appliances over Wi-Fi from a phone app or by voice command.',
        'Used an ESP32 with the Blynk app, and an ESP8266 with SinricPro for Google Assistant and Alexa.'
      ],
      detail: {
        overview: 'Switches home appliances over Wi-Fi from a phone app or by voice command.',
        solution: 'Used an ESP32 with the Blynk app, and an ESP8266 with SinricPro for Google Assistant and Alexa.',
        hardware: ['ESP32', 'ESP8266', 'Relay Module'],
        software: ['Blynk', 'SinricPro', 'Google Assistant', 'Alexa', 'Wi-Fi'],
        challenges: 'Maintaining reliable Wi-Fi connectivity across both phone-app control and voice-assistant platforms.',
        results: 'Appliance switching over Wi-Fi via the Blynk app, Google Assistant, and Amazon Alexa.'
      }
    },
    {
      id: 'iot-environmental-telemetry-node',
      title: 'IoT Environmental Telemetry Node',
      category: 'Personal Project',
      tech: ['ESP32', 'DHT22', 'ThingSpeak'],
      repo: 'https://github.com/bandajairaj2k5/IoT-Weather-Station-ESP32-ThingSpeak',
      highlights: [
        'A weather station that records temperature and humidity and shows them online.',
        'An ESP32 reads a DHT22 sensor and publishes the readings to a ThingSpeak cloud channel.'
      ],
      detail: {
        overview: 'A weather station that records temperature and humidity and shows them online.',
        solution: 'An ESP32 reads a DHT22 sensor and publishes the readings to a ThingSpeak cloud channel.',
        hardware: ['ESP32', 'DHT22 Sensor'],
        software: ['ThingSpeak', 'Wi-Fi'],
        challenges: 'Handling DHT22 read timing and reliable cloud publishing over Wi-Fi.',
        results: 'Temperature and humidity readings recorded and displayed online on ThingSpeak.'
      }
    },
    {
      id: 'ultrasonic-obstacle-sensing-radar',
      title: 'Ultrasonic Obstacle-Sensing Radar',
      category: 'Personal Project',
      tech: ['ESP32', 'C++', 'ultrasonic sensor', 'servo'],
      highlights: [
        'Scans the area ahead and measures object distance at each angle, like a simple radar.',
        'Mounted an ultrasonic sensor on a servo and handled sensor noise and timing in ESP32 firmware.'
      ],
      detail: {
        overview: 'Scans the area ahead and measures object distance at each angle, like a simple radar.',
        solution: 'Mounted an ultrasonic sensor on a servo and handled sensor noise and timing in ESP32 firmware.',
        hardware: ['ESP32', 'Ultrasonic sensor', 'Servo'],
        software: ['C++', 'ESP32 firmware'],
        challenges: 'Handling sensor noise and timing in ESP32 firmware during servo sweeps.',
        results: 'Area scan measuring object distance at each angle.'
      }
    },
    {
      id: 'pwm-motor-drive-rc-vehicle',
      title: 'PWM Motor Drive System for an RC Vehicle',
      category: 'Personal Project',
      tech: ['ESP32', 'C++', 'TB6612FNG / DRV8833'],
      highlights: [
        'Controls the speed and movement of a small remote-controlled car.',
        'Drove DC motors with ESP32 PWM signals through a motor driver, tuned by step-by-step testing.'
      ],
      detail: {
        overview: 'Controls the speed and movement of a small remote-controlled car.',
        solution: 'Drove DC motors with ESP32 PWM signals through a motor driver, tuned by step-by-step testing.',
        hardware: ['ESP32', 'TB6612FNG / DRV8833', 'DC Motors'],
        software: ['C++', 'ESP32 PWM'],
        challenges: 'Tuning PWM signals and motor-driver interfacing through step-by-step testing.',
        results: 'Speed and movement control of a small remote-controlled car.'
      }
    },
    {
      id: 'archie-portfolio-assistant',
      title: 'ARCHIE: LLM-Powered Portfolio Assistant',
      category: 'Personal Project',
      tech: ['JavaScript', 'Gemini API'],
      highlights: [
        'A chat assistant on my portfolio website that answers questions about my work.',
        'Connected a JavaScript web interface to Google’s Gemini model to generate the replies.'
      ],
      detail: {
        overview: 'A chat assistant on my portfolio website that answers questions about my work.',
        solution: 'Connected a JavaScript web interface to Google’s Gemini model to generate the replies.',
        hardware: ['Web Browser'],
        software: ['JavaScript', 'Gemini API'],
        challenges: 'Connecting the web interface to Google’s Gemini model while keeping replies grounded in portfolio data.',
        results: 'Interactive chat assistant on the portfolio website answering questions about Jairaj’s work.'
      }
    },
    {
      id: 'arm-cortex-m4-gpio-drivers',
      title: 'ARM Cortex-M4 Register-Level GPIO Drivers',
      category: 'Personal Project',
      tech: ['STM32F411', 'C'],
      highlights: [
        'Controls an LED and reads a button on an STM32 board without vendor libraries (no HAL/CMSIS).',
        'Wrote C code that sets clock and GPIO registers directly, using the reference-manual register map.'
      ],
      detail: {
        overview: 'Controls an LED and reads a button on an STM32 board without vendor libraries (no HAL/CMSIS).',
        solution: 'Wrote C code that sets clock and GPIO registers directly, using the reference-manual register map.',
        hardware: ['STM32F411 (BlackPill)', 'LED & Push Button'],
        software: ['C', 'Direct Register Manipulation (No HAL/CMSIS)'],
        challenges: 'Setting clock and GPIO registers directly from the reference-manual register map without vendor libraries.',
        results: 'LED control and button input working on STM32F411 without HAL or CMSIS.'
      }
    }
  ],
  training: [
    {
      title: 'ROBO AI: Robotics & AI Industrial Training Program',
      org: 'My Equation',
      period: 'Jul–Sep 2026',
      details: 'Certificate of Appreciation; completed industrial projects; letter of endorsement issued 20 Nov 2026'
    }
  ],
  certifications: [
    { name: 'ROBO AI: Robotics & AI Industrial Training Program, My Equation (Jul–Sep 2026)' },
    { name: 'JIJNASA National Event, Electronics (2024)' },
    { name: 'Aigen Labs, Drone Training and UAV Basics (2024)' },
    { name: 'Outskill, Python and AI Fundamentals (2026)' },
    { name: 'KMCE, Hackathon (2024)' }
  ],
  recruiterHints: {
    whyHire: 'Final-year ECE student (2027) with hands-on project experience in embedded firmware, microcontroller systems, IoT and robotics using ESP32, ESP8266, STM32, Arduino, C/C++ and Python.',
    bestFitRoles: ['Embedded Systems Intern', 'Embedded Software Engineer', 'Firmware Validation Engineer', 'Test Engineer']
  }
};
