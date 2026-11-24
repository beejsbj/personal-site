/**
 * Enhanced TendrilEffect - Modular organic tendril animation system
 * Now with uneven gradients, smoothness control, and grid mode
 * 
 * @class TendrilEffect
 * @description Creates animated organic or grid-based tendrils from specified elements
 */
class TendrilEffect {
    constructor(config = {}) {
        // Default configuration
        this.defaultConfig = {
            target: '.led-toggle',              // Element selector, element, or NodeList
            container: 'body',                  // Container for SVG
            primaryColor: '#00ff88',            // Main tendril color
            secondaryColor: '#008844',          // Branch color
            secondaryOpacity: 0.8,              // Secondary color opacity (0-1)
            tendrilWidth: 2,                    // Main tendril stroke width
            branchWidth: 1,                     // Branch stroke width
            tendrilCount: 6,                    // Number of main tendrils per element
            branchCount: 3,                     // Average branches per tendril
            curviness: 1,                       // Path organic variation (0.1-3)
            smoothness: 0.7,                    // Path smoothness (0=angular, 1=smooth)
            gridMode: false,                    // Enable grid/mainframe movement pattern
            glowIntensity: 1,                   // Glow effect strength (0-2)
            overallBlur: 0,                     // Overall blur effect for all roots (0-5)
            animationSpeed: 1,                  // Animation speed multiplier
            tendrilLength: 120,                 // Base tendril length
            soilEmergence: false,               // Enable soil diving effect
            emergenceFrequency: 8,              // Seconds between emergence cycles
            onActivate: null,                   // Callback when tendril activates
            onDeactivate: null,                 // Callback when tendril deactivates
            autoInit: true                      // Auto-initialize on creation
        };

        this.config = { ...this.defaultConfig, ...config };
        this.svg = null;
        this.activeTendrils = new Map();
        this.emergenceTimers = new Map();
        this.isInitialized = false;

        if (this.config.autoInit) {
            this.init();
        }
    }

    /**
     * Initialize the tendril system
     */
    init() {
        if (this.isInitialized) return;

        this.createSVGContainer();
        this.setupEventListeners();
        this.updateCSSVariables();
        this.isInitialized = true;
    }

    /**
     * Create SVG container and gradients
     */
    createSVGContainer() {
        const container = typeof this.config.container === 'string' 
            ? document.querySelector(this.config.container) 
            : this.config.container;

        if (!container) {
            console.error('TendrilEffect: Container not found');
            return;
        }

        // Remove existing SVG if present
        const existingSVG = container.querySelector('.tendril-effect-svg');
        if (existingSVG) {
            existingSVG.remove();
        }

        this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        this.svg.setAttribute('class', 'tendril-effect-svg');
        this.svg.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 1;
        `;

        // Generate unique ID for this instance
        // (the original set this after the gradients were built, so their ids read "undefined"
        // while the paths pointed at the real id, and tendrils were invisible until a config change)
        this.id = 'tendril-' + Math.random().toString(36).substr(2, 9);

        // Create gradients
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        defs.innerHTML = `
            <linearGradient id="tendrilGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:${this.config.primaryColor};stop-opacity:1" />
                <stop offset="20%" style="stop-color:${this.config.primaryColor};stop-opacity:0.7" />
                <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity}" />
            </linearGradient>
            <linearGradient id="tendrilEmergenceGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:${this.config.primaryColor};stop-opacity:0.2" />
                <stop offset="20%" style="stop-color:${this.config.primaryColor};stop-opacity:0.2" />
                <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity * 0.8}" />
            </linearGradient>
            <linearGradient id="branchGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity}" />
                <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity * 0.4}" />
            </linearGradient>
            <filter id="glowFilter-${this.id}">
                <feGaussianBlur stdDeviation="${this.config.glowIntensity * 3}" result="coloredBlur"/>
                <feMerge> 
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
            </filter>
            <filter id="overallBlur-${this.id}">
                <feGaussianBlur stdDeviation="${this.config.overallBlur}" result="blurred"/>
            </filter>
        `;

        this.svg.appendChild(defs);
        container.appendChild(this.svg);
    }

    /**
     * Set up event listeners for target elements
     */
    setupEventListeners() {
        const targets = this.getTargetElements();

        targets.forEach((element, index) => {
            element.addEventListener('click', (e) => {
                this.toggleTendril(element, index);
            });

            // Store reference for position updates
            element.setAttribute('data-tendril-id', index);
        });

        // Update positions on scroll/resize
        window.addEventListener('scroll', () => this.updateAllPositions());
        window.addEventListener('resize', () => this.updateAllPositions());
    }

    /**
     * Get target elements based on config
     */
    getTargetElements() {
        const { target } = this.config;

        if (typeof target === 'string') {
            return Array.from(document.querySelectorAll(target));
        } else if (target instanceof NodeList) {
            return Array.from(target);
        } else if (target instanceof HTMLElement) {
            return [target];
        } else if (Array.isArray(target)) {
            return target;
        }

        console.error('TendrilEffect: Invalid target specified');
        return [];
    }

    /**
     * Toggle tendril for a specific element
     */
    toggleTendril(element, elementId) {
        const isActive = this.activeTendrils.has(elementId);

        if (isActive) {
            this.deactivateTendril(element, elementId);
        } else {
            this.activateTendril(element, elementId);
        }
    }

    /**
     * Activate tendril for element
     */
    activateTendril(element, elementId) {
        element.classList.add('active');

        // LED activation animation
        gsap.to(element, {
            scale: 1.2,
            duration: 0.2 / this.config.animationSpeed,
            yoyo: true,
            repeat: 1,
            ease: "power2.out"
        });

        if (this.config.glowIntensity > 0) {
            this.createGlowEffect(element);
        }

        this.generateTendrils(element, elementId);

        if (this.config.onActivate) {
            this.config.onActivate(element, elementId);
        }
    }

    /**
     * Deactivate tendril for element
     */
    deactivateTendril(element, elementId) {
        element.classList.remove('active');
        this.removeTendrils(elementId);

        if (this.config.onDeactivate) {
            this.config.onDeactivate(element, elementId);
        }
    }

    /**
     * Create glow effect
     */
    createGlowEffect(element) {
        const rect = element.getBoundingClientRect();
        const glow = document.createElement('div');
        glow.style.cssText = `
            position: absolute;
            width: ${100 * this.config.glowIntensity}px;
            height: ${100 * this.config.glowIntensity}px;
            border-radius: 50%;
            background: radial-gradient(circle, ${this.config.primaryColor}1A 0%, transparent 70%);
            pointer-events: none;
            opacity: 0;
            transform: translate(-50%, -50%);
            left: ${rect.left + rect.width / 2}px;
            top: ${rect.top + rect.height / 2}px;
            z-index: 0;
        `;

        document.body.appendChild(glow);

        gsap.to(glow, {
            opacity: this.config.glowIntensity,
            scale: 2,
            duration: 0.5 / this.config.animationSpeed,
            ease: "power2.out",
            onComplete: () => {
                gsap.to(glow, {
                    opacity: 0,
                    duration: 1 / this.config.animationSpeed,
                    onComplete: () => glow.remove()
                });
            }
        });
    }

    /**
     * Get element position
     */
    getElementPosition(element) {
        const rect = element.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    /**
     * Generate tendrils for element
     */
    generateTendrils(element, elementId) {
        const startPos = this.getElementPosition(element);
        const tendrils = [];

        // Create main tendrils
        for (let i = 0; i < this.config.tendrilCount; i++) {
            const tendril = this.createTendril(startPos, i);
            tendrils.push(tendril);
            this.svg.appendChild(tendril.element);

            this.animateTendrilGrowth(tendril, i);

            // Create branches
            setTimeout(() => {
                const branches = this.createBranches(tendril, startPos);
                tendrils.push(...branches);
            }, (300 + i * 100) / this.config.animationSpeed);
        }

        this.activeTendrils.set(elementId, { 
            tendrils, 
            element, 
            startPos,
            isSubmerged: false 
        });

        // Start soil emergence effect if enabled
        if (this.config.soilEmergence) {
            this.startEmergenceCycle(elementId);
        }
    }

    /**
     * Create tendril path - either organic or grid-based
     */
    createTendril(startPos, index) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'tendril-path');
        path.setAttribute('stroke', `url(#tendrilGradient-${this.id})`);
        path.setAttribute('stroke-width', this.config.tendrilWidth);
        path.setAttribute('fill', 'none');

        // Apply filters based on configuration
        let filterString = '';
        if (this.config.glowIntensity > 0) {
            filterString += `url(#glowFilter-${this.id})`;
        }
        if (this.config.overallBlur > 0) {
            filterString += filterString ? ` url(#overallBlur-${this.id})` : `url(#overallBlur-${this.id})`;
        }
        if (filterString) {
            path.setAttribute('filter', filterString);
        }

        const angle = (index * (360 / this.config.tendrilCount)) + 
                     (Math.random() - 0.5) * 40 * this.config.curviness;
        const length = this.config.tendrilLength + Math.random() * 80;

        // Extend length for soil emergence
        const finalLength = this.config.soilEmergence ? length * 2 : length;

        // Choose path creation method based on grid mode
        const pathData = this.config.gridMode 
            ? this.createGridPath(startPos, angle, finalLength)
            : this.createOrganicPath(startPos, angle, finalLength);

        path.setAttribute('d', pathData);

        // Set up for animation
        const pathLength = path.getTotalLength();
        path.style.strokeDasharray = pathLength;
        path.style.strokeDashoffset = pathLength;

        return { 
            element: path, 
            pathData, 
            length: pathLength, 
            isEmergent: false,
            originalGradient: `url(#tendrilGradient-${this.id})`
        };
    }

    /**
     * Create grid-based path for mainframe effect
     */
    createGridPath(start, angle, length) {
        const points = [];
        points.push({ x: start.x, y: start.y });

        let currentX = start.x;
        let currentY = start.y;
        let remainingLength = length;

        // Start with initial direction
        let direction = Math.round(angle / 90) * 90; // Snap to 90-degree increments

        while (remainingLength > 20) {
            // Determine segment length (20-60 pixels for grid-like appearance)
            const segmentLength = Math.min(20 + Math.random() * 40, remainingLength);

            // Move in current direction
            switch (direction % 360) {
                case 0:   // Right
                    currentX += segmentLength;
                    break;
                case 90:  // Down
                    currentY += segmentLength;
                    break;
                case 180: // Left
                    currentX -= segmentLength;
                    break;
                case 270: // Up
                    currentY -= segmentLength;
                    break;
            }

            points.push({ x: currentX, y: currentY });
            remainingLength -= segmentLength;

            // Randomly turn 90 degrees (or continue straight)
            if (Math.random() < 0.4) { // 40% chance to turn
                direction += (Math.random() < 0.5 ? -90 : 90);
            }
        }

        // Build path data with sharp corners (no curves for grid mode)
        let pathData = `M ${points[0].x} ${points[0].y}`;
        for (let i = 1; i < points.length; i++) {
            pathData += ` L ${points[i].x} ${points[i].y}`;
        }

        return pathData;
    }

    /**
     * Create organic curved path
     */
    createOrganicPath(start, angle, length) {
        const points = [];
        points.push({ x: start.x, y: start.y });

        const segments = 8 + Math.floor(Math.random() * 4 * this.config.curviness);
        const segmentLength = length / segments;

        let currentX = start.x;
        let currentY = start.y;
        let currentAngle = angle;

        for (let i = 1; i <= segments; i++) {
            const angleVariation = (Math.random() - 0.5) * 40 * this.config.curviness;
            currentAngle += angleVariation;

            const segLength = segmentLength + (Math.random() - 0.5) * 20 * this.config.curviness;
            currentX += Math.cos(currentAngle * Math.PI / 180) * segLength;
            currentY += Math.sin(currentAngle * Math.PI / 180) * segLength;

            points.push({ x: currentX, y: currentY });
        }

        // Build path based on smoothness setting
        let pathData = `M ${points[0].x} ${points[0].y}`;

        if (this.config.smoothness > 0.5) {
            // Smooth curves
            for (let i = 1; i < points.length - 1; i++) {
                const current = points[i];
                const next = points[i + 1];

                const controlVariation = 20 * this.config.curviness * this.config.smoothness;
                const controlX = current.x + (Math.random() - 0.5) * controlVariation;
                const controlY = current.y + (Math.random() - 0.5) * controlVariation;

                if (i === 1) {
                    pathData += ` Q ${controlX} ${controlY} ${next.x} ${next.y}`;
                } else {
                    pathData += ` T ${next.x} ${next.y}`;
                }
            }
        } else {
            // Angular/straight segments
            for (let i = 1; i < points.length; i++) {
                pathData += ` L ${points[i].x} ${points[i].y}`;
            }
        }

        return pathData;
    }

    /**
     * Animate tendril growth
     */
    animateTendrilGrowth(tendril, delay) {
        gsap.to(tendril.element, {
            strokeDashoffset: 0,
            opacity: 0.8,
            duration: 1.2 / this.config.animationSpeed,
            delay: (delay * 0.15) / this.config.animationSpeed,
            ease: "power2.out"
        });

        // Add subtle pulsing
        gsap.to(tendril.element, {
            opacity: 0.6,
            duration: (2 + Math.random()) / this.config.animationSpeed,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
            delay: (delay * 0.15 + 1) / this.config.animationSpeed
        });
    }

    /**
     * Create branch tendrils
     */
    createBranches(parentTendril, startPos) {
        const branches = [];
        const branchCount = Math.max(1, this.config.branchCount + Math.floor(Math.random() * 2 - 1));

        const parentPath = parentTendril.element;
        const parentLength = parentTendril.length;

        for (let i = 0; i < branchCount; i++) {
            const branchPoint = parentPath.getPointAtLength(parentLength * (0.3 + i * 0.2));

            const branch = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            branch.setAttribute('class', 'branch-path');
            branch.setAttribute('stroke', `url(#branchGradient-${this.id})`);
            branch.setAttribute('stroke-width', this.config.branchWidth);
            branch.setAttribute('fill', 'none');

            // Apply filters based on configuration
            let filterString = '';
            if (this.config.glowIntensity > 0) {
                filterString += `url(#glowFilter-${this.id})`;
            }
            if (this.config.overallBlur > 0) {
                filterString += filterString ? ` url(#overallBlur-${this.id})` : `url(#overallBlur-${this.id})`;
            }
            if (filterString) {
                branch.setAttribute('filter', filterString);
            }

            const branchAngle = this.config.gridMode 
                ? (Math.round(Math.random() * 4) * 90) // 90-degree angles for grid mode
                : (Math.random() * 120 - 60); // Natural angles for organic mode

            const branchLength = (30 + Math.random() * 40) * (this.config.tendrilLength / 120);

            const branchPath = this.config.gridMode
                ? this.createGridPath(branchPoint, branchAngle, branchLength)
                : this.createOrganicPath(branchPoint, branchAngle, branchLength);

            branch.setAttribute('d', branchPath);

            const branchPathLength = branch.getTotalLength();
            branch.style.strokeDasharray = branchPathLength;
            branch.style.strokeDashoffset = branchPathLength;

            this.svg.appendChild(branch);
            branches.push({ element: branch, pathData: branchPath, length: branchPathLength });

            gsap.to(branch, {
                strokeDashoffset: 0,
                opacity: 0.6,
                duration: 0.8 / this.config.animationSpeed,
                delay: (i * 0.2) / this.config.animationSpeed,
                ease: "power2.out"
            });
        }

        return branches;
    }

    /**
     * Start soil emergence cycle
     */
    startEmergenceCycle(elementId) {
        if (this.emergenceTimers.has(elementId)) {
            clearInterval(this.emergenceTimers.get(elementId));
        }

        const timer = setInterval(() => {
            const data = this.activeTendrils.get(elementId);
            if (!data) {
                clearInterval(timer);
                this.emergenceTimers.delete(elementId);
                return;
            }

            this.performSoilEmergence(data);
        }, this.config.emergenceFrequency * 1000);

        this.emergenceTimers.set(elementId, timer);
    }

    /**
     * Perform soil emergence effect via gradient animation
     */
    performSoilEmergence(tendrilData) {
        const { tendrils } = tendrilData;

        tendrils.forEach((tendril, index) => {
            if (!tendril.element.parentNode || tendril.element.classList.contains('branch-path')) return;

            // Random chance for each tendril to emerge
            if (Math.random() < 0.3) {
                // Switch to emergence gradient and animate it moving along the path
                tendril.element.setAttribute('stroke', `url(#tendrilEmergenceGradient-${this.id})`);
                tendril.isEmergent = true;

                // Create gradient movement effect by animating stroke-dashoffset
                gsap.to(tendril.element, {
                    strokeDashoffset: -tendril.length * 0.3,
                    duration: 2,
                    ease: "power2.inOut",
                    delay: index * 0.1,
                    onComplete: () => {
                        // Re-emerge after random delay
                        gsap.to(tendril.element, {
                            strokeDashoffset: 0,
                            duration: 1.5,
                            ease: "power2.out",
                            delay: 1 + Math.random() * 3,
                            onComplete: () => {
                                // Return to normal gradient
                                tendril.element.setAttribute('stroke', tendril.originalGradient);
                                tendril.isEmergent = false;
                            }
                        });
                    }
                });
            }
        });
    }

    /**
     * Update positions for all active tendrils
     */
    updateAllPositions() {
        this.activeTendrils.forEach((data, elementId) => {
            const newPos = this.getElementPosition(data.element);
            const deltaX = newPos.x - data.startPos.x;
            const deltaY = newPos.y - data.startPos.y;

            if (deltaX !== 0 || deltaY !== 0) {
                data.tendrils.forEach(tendril => {
                    if (tendril.element && tendril.element.parentNode) {
                        tendril.element.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
                    }
                });
                data.startPos = newPos;
            }
        });
    }

    /**
     * Remove tendrils for element
     */
    removeTendrils(elementId) {
        // Clear emergence timer
        if (this.emergenceTimers.has(elementId)) {
            clearInterval(this.emergenceTimers.get(elementId));
            this.emergenceTimers.delete(elementId);
        }

        const data = this.activeTendrils.get(elementId);
        if (data) {
            data.tendrils.forEach(tendril => {
                if (tendril.element && tendril.element.parentNode) {
                    gsap.to(tendril.element, {
                        opacity: 0,
                        strokeDashoffset: tendril.length,
                        duration: 0.8 / this.config.animationSpeed,
                        ease: "power2.in",
                        onComplete: () => {
                            if (tendril.element.parentNode) {
                                tendril.element.remove();
                            }
                        }
                    });
                }
            });
            this.activeTendrils.delete(elementId);
        }
    }

    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        this.updateCSSVariables();
        this.updateGradients();

        // Restart all active tendrils with new config
        const activeIds = Array.from(this.activeTendrils.keys());
        activeIds.forEach(id => {
            const data = this.activeTendrils.get(id);
            this.removeTendrils(id);
            setTimeout(() => {
                this.activateTendril(data.element, id);
            }, 500);
        });
    }

    /**
     * Update CSS custom properties
     */
    updateCSSVariables() {
        document.documentElement.style.setProperty('--primary-color', this.config.primaryColor);
        document.documentElement.style.setProperty('--secondary-color', this.config.secondaryColor);
        document.documentElement.style.setProperty('--primary-glow', this.config.primaryColor + '80');
    }

    /**
     * Update SVG gradients with 20% primary, 80% secondary distribution
     */
    updateGradients() {
        if (!this.svg) return;

        const defs = this.svg.querySelector('defs');
        if (defs) {
            defs.innerHTML = `
                <linearGradient id="tendrilGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:${this.config.primaryColor};stop-opacity:1" />
                    <stop offset="20%" style="stop-color:${this.config.primaryColor};stop-opacity:0.7" />
                    <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity}" />
                </linearGradient>
                <linearGradient id="tendrilEmergenceGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:${this.config.primaryColor};stop-opacity:0.2" />
                    <stop offset="20%" style="stop-color:${this.config.primaryColor};stop-opacity:0.2" />
                    <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity * 0.8}" />
                </linearGradient>
                <linearGradient id="branchGradient-${this.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity}" />
                    <stop offset="100%" style="stop-color:${this.config.secondaryColor};stop-opacity:${this.config.secondaryOpacity * 0.4}" />
                </linearGradient>
                <filter id="glowFilter-${this.id}">
                    <feGaussianBlur stdDeviation="${this.config.glowIntensity * 3}" result="coloredBlur"/>
                    <feMerge> 
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
                <filter id="overallBlur-${this.id}">
                    <feGaussianBlur stdDeviation="${this.config.overallBlur}" result="blurred"/>
                </filter>
            `;
        }
    }

    /**
     * Destroy the tendril system
     */
    destroy() {
        // Clear all timers
        this.emergenceTimers.forEach(timer => clearInterval(timer));
        this.emergenceTimers.clear();

        // Remove all tendrils
        Array.from(this.activeTendrils.keys()).forEach(id => {
            this.removeTendrils(id);
        });

        // Remove SVG
        if (this.svg && this.svg.parentNode) {
            this.svg.remove();
        }

        // Remove event listeners
        window.removeEventListener('scroll', this.updateAllPositions);
        window.removeEventListener('resize', this.updateAllPositions);

        this.isInitialized = false;
    }
}

// Demo Implementation (the original's config panel is cut down to grid mode and smoothness).
const tendrilEffect = new TendrilEffect({
  target: '.led-toggle',
  container: 'body'
});

const gridModeIndicator = document.getElementById('gridModeIndicator');
const gridMode = document.getElementById('gridMode');
const smoothness = document.getElementById('smoothness');
const smoothnessValue = document.getElementById('smoothnessValue');

function updateTendrilConfig() {
  tendrilEffect.updateConfig({
    smoothness: parseFloat(smoothness.value),
    gridMode: gridMode.checked
  });
}

smoothness.addEventListener('input', () => {
  smoothnessValue.textContent = smoothness.value;
  updateTendrilConfig();
});

gridMode.addEventListener('change', (e) => {
  updateTendrilConfig();
  gridModeIndicator.classList.toggle('active', e.target.checked);
});

// Reduced motion: tendrils appear drawn at once and skip the endless pulse.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const growWithMotion = tendrilEffect.animateTendrilGrowth.bind(tendrilEffect);
tendrilEffect.animateTendrilGrowth = (tendril, delay) => {
  if (reduceMotion.matches) {
    gsap.set(tendril.element, { strokeDashoffset: 0, opacity: 0.8 });
  } else {
    growWithMotion(tendril, delay);
  }
};

// Make tendrilEffect globally available for testing
window.tendrilEffect = tendrilEffect;
window.TendrilEffect = TendrilEffect;
