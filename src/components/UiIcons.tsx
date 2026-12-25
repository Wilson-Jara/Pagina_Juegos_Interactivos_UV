type IconProps = {
    size?: number;
    className?: string;
};

const baseProps = (size: number, className?: string) => ({
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
});

export function IconPlay({ size = 16, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M8.5 5.5 18.5 12l-10 6.5v-13Z" fill="currentColor" stroke="none" />
        </svg>
    );
}

export function IconPlus({ size = 16, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M12 5v14M5 12h14" />
        </svg>
    );
}

export function IconSearch({ size = 16, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
        </svg>
    );
}

export function IconArrowLeft({ size = 16, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M19 12H5" />
            <path d="m11 6-6 6 6 6" />
        </svg>
    );
}

export function IconLock({ size = 15, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
    );
}

export function IconShield({ size = 15, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M12 3 5 6v6c0 4.8 3 7.8 7 9 4-1.2 7-4.2 7-9V6l-7-3Z" />
            <path d="m9.5 12 1.8 1.8 3.5-3.6" />
        </svg>
    );
}

export function IconTrophy({ size = 18, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M8 21h8" />
            <path d="M12 17v4" />
            <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
            <path d="M7 6H4v2a3 3 0 0 0 3 3" />
            <path d="M17 6h3v2a3 3 0 0 1-3 3" />
        </svg>
    );
}

export function IconBan({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <circle cx="12" cy="12" r="8.5" />
            <path d="m6.5 6.5 11 11" />
        </svg>
    );
}

export function IconTrash({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M4 7h16" />
            <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
        </svg>
    );
}

export function IconImage({ size = 24, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <circle cx="8.5" cy="10" r="1.5" />
            <path d="m21 15-4.5-4.5L8 19" />
        </svg>
    );
}

export function IconUpload({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M12 16V6" />
            <path d="m8 10 4-4 4 4" />
            <path d="M4 18h16" />
        </svg>
    );
}

export function IconClose({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="m6 6 12 12M18 6 6 18" />
        </svg>
    );
}

export function IconHandOpen({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M18 11V6a1.5 1.5 0 0 0-3 0v4" />
            <path d="M15 10V4.5a1.5 1.5 0 0 0-3 0V10" />
            <path d="M12 10V5.5a1.5 1.5 0 0 0-3 0V11" />
            <path d="M9 11V8a1.5 1.5 0 0 0-3 0v5a6 6 0 0 0 12 0v-2Z" />
        </svg>
    );
}

export function IconHandClosed({ size = 14, className }: IconProps) {
    return (
        <svg {...baseProps(size, className)}>
            <path d="M7 11a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3a5 5 0 0 1-5 5h-1a4 4 0 0 1-4-4v-4Z" />
            <path d="M10 9V7.5a1.5 1.5 0 0 1 3 0V9" />
            <path d="M13 9V8a1.5 1.5 0 0 1 3 0v1" />
        </svg>
    );
}
