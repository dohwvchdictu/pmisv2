import { Head } from '@inertiajs/react';
import Heading from '@/components/heading';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';

type Props = {
    profile: {
        name: string;
        email: string | null;
        hris_id: number | null;
    };
};

/** Read-only: account details come from HRIS and cannot be changed here. */
export default function Profile({ profile }: Props) {
    return (
        <>
            <Head title="Profile" />

            <h1 className="sr-only">Profile</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Profile"
                    description="Your account details come from HRIS. To change them, update your HRIS record."
                />

                <div className="space-y-6">
                    <div className="grid gap-2">
                        <Label htmlFor="name">Name</Label>
                        <Input
                            id="name"
                            className="mt-1 block w-full"
                            value={profile.name}
                            readOnly
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="email">Email address</Label>
                        <Input
                            id="email"
                            type="email"
                            className="mt-1 block w-full"
                            value={profile.email ?? ''}
                            placeholder="No email on record"
                            readOnly
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="hris_id">HRIS ID</Label>
                        <Input
                            id="hris_id"
                            className="mt-1 block w-full"
                            value={profile.hris_id?.toString() ?? ''}
                            placeholder="Not linked to HRIS"
                            readOnly
                        />
                    </div>
                </div>
            </div>
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile',
            href: edit(),
        },
    ],
};
