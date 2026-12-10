import 'dotenv/config';
import * as argon2 from 'argon2';
import { createInterface } from 'node:readline/promises';
import { emitKeypressEvents } from 'node:readline';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

async function askEmail(): Promise<string> {
    const terminal = createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    try {
        return (await terminal.question('Administrator email: ')).trim();
    } finally {
        terminal.close();
    }
}

async function askHiddenPassword(prompt: string): Promise<string> {
    if (!process.stdin.isTTY || !process.stdin.setRawMode) {
        throw new Error(
            'Interactive password input requires a terminal. Run the installation directly in a terminal.',
        );
    }

    return new Promise((resolve, reject) => {
        let password = '';

        console.log(prompt);
        process.stdout.write('');

        emitKeypressEvents(process.stdin);
        process.stdin.setRawMode(true);
        process.stdin.resume();

        const cleanup = () => {
            process.stdin.removeListener('keypress', onKeypress);
            process.stdin.setRawMode(false);
            process.stdin.pause();
            process.stdout.write('\n');
        };

        const onKeypress = (
            character: string,
            key: { name?: string; ctrl?: boolean; meta?: boolean },
        ) => {
            if (key.ctrl && key.name === 'c') {
                cleanup();
                reject(new Error('Password setup cancelled.'));
                return;
            }

            if (key.name === 'return' || key.name === 'enter') {
                cleanup();
                resolve(password);
                return;
            }

            if (key.name === 'backspace') {
                if (password.length > 0) {
                    password = password.slice(0, -1);
                    process.stdout.write('\b \b');
                }
                return;
            }

            if (!key.ctrl && !key.meta && character && character.length > 0) {
                const printable = [...character]
                    .filter((char) => char >= ' ')
                    .join('');

                password += printable;
                process.stdout.write('*'.repeat(printable.length));
            }
        };

        process.stdin.on('keypress', onKeypress);
    });
}

async function collectAdminCredentials(): Promise<{
    email: string;
    password: string;
}> {
    const email = await askEmail();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Please enter a valid administrator email address.');
    }

    const password = await askHiddenPassword(
        'Administrator password (minimum 12 characters): ',
    );

    if (password.length < 12) {
        throw new Error(
            'Administrator password must contain at least 12 characters.',
        );
    }

    const confirmation = await askHiddenPassword(
        'Confirm administrator password: ',
    );

    if (password !== confirmation) {
        throw new Error('The passwords do not match. Please try again.');
    }

    return { email, password };
}

async function main(): Promise<void> {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
        throw new Error('DATABASE_URL is not defined.');
    }

    const adapter = new PrismaPg({ connectionString });
    const prisma = new PrismaClient({ adapter });

    try {
        const existingAdmin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                status: 'ACTIVE',
            },
            select: { id: true, email: true },
        });

        if (existingAdmin) {
            console.log(`Active ADMIN already exists: ${existingAdmin.email}`);
            return;
        }

        console.log('');
        console.log('MatchIT - Initial Administrator Setup');
        console.log('Create the first active administrator account.');
        console.log('');

        const { email, password } = await collectAdminCredentials();
        const passwordHash = await argon2.hash(password);

        const admin = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`
                WITH lock_result AS MATERIALIZED (
                    SELECT pg_advisory_xact_lock(141009)
                )
                SELECT 1::int AS lock_acquired
                FROM lock_result
            `;

            const activeAdmin = await tx.user.findFirst({
                where: {
                    role: 'ADMIN',
                    status: 'ACTIVE',
                },
                select: { id: true, email: true },
            });

            if (activeAdmin) {
                throw new Error(
                    `An active ADMIN already exists: ${activeAdmin.email}`,
                );
            }

            const existingUser = await tx.user.findUnique({
                where: { email },
                select: { id: true },
            });

            if (existingUser) {
                throw new Error(
                    `${email} already exists but does not have the ADMIN role.`,
                );
            }

            return tx.user.create({
                data: {
                    email,
                    passwordHash,
                    firstName: 'Admin',
                    lastName: 'User',
                    role: 'ADMIN',
                    status: 'ACTIVE',
                },
                select: {
                    id: true,
                    email: true,
                    role: true,
                    status: true,
                },
            });
        });

        console.log('');
        console.log('Administrator account created successfully:');
        console.log(admin);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    console.error('');
    console.error('Failed to ensure admin account.');

    if (error instanceof Error) {
        console.error(error.message);
    } else {
        console.error(error);
    }

    process.exitCode = 1;
});
