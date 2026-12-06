<script lang="ts">
	const PATHS = {
		play: 'M8 5.5v13l11-6.5z',
		pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
		replay: 'M12 5V2L7 6.5 12 11V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
		prev: 'M7 6h2v12H7zM20 6v12l-9-6z',
		next: 'M15 6h2v12h-2zM4 6l9 6-9 6z',
		settings:
			'M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zm8.2 4.3.03-.9-.03-.9 2-1.6-2-3.4-2.4.9a7.7 7.7 0 0 0-1.6-.9L15.8 3h-3.9l-.4 2.6c-.6.2-1.1.5-1.6.9L7.5 5.6l-2 3.4 2 1.6-.03.9.03.9-2 1.6 2 3.4 2.4-.9c.5.4 1 .7 1.6.9l.4 2.6h3.9l.4-2.6c.6-.2 1.1-.5 1.6-.9l2.4.9 2-3.4z',
		sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 17.7l1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z',
		moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
		menu: 'M3 6h18v2H3zM3 11h18v2H3zM3 16h18v2H3z',
		close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
		chevronRight: 'M9 6l6 6-6 6-1.4-1.4 4.6-4.6-4.6-4.6z',
		chevronLeft: 'M15 6l-6 6 6 6 1.4-1.4L11.8 12l4.6-4.6z',
		chevronDown: 'M6 9l6 6 6-6-1.4-1.4-4.6 4.6-4.6-4.6z',
		branch:
			'M7 3a2.5 2.5 0 0 1 1 4.8v3.4A6 6 0 0 0 13 14h1.2a2.5 2.5 0 1 1 0 2H13a8 8 0 0 1-5-1.8V16.2A2.5 2.5 0 1 1 6 16.2V7.8A2.5 2.5 0 0 1 7 3z',
		keyboard:
			'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm2 3v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm4 0v2h2V9zM7 13v2h10v-2z',
		film: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v2h2V6zm12 0v2h2V6zM5 10v2h2v-2zm12 0v2h2v-2zM5 14v2h2v-2zm12 0v2h2v-2zM9 6v12h6V6z',
		compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm3.5 6.5-2 5-5 2 2-5z'
	} as const;
	let { name, size = 20, label }: { name: keyof typeof PATHS; size?: number; label?: string } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="currentColor"
	aria-hidden={label ? undefined : 'true'}
	role={label ? 'img' : undefined}
	aria-label={label}
>
	<path d={PATHS[name]} />
</svg>
