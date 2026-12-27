"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { Play, Plus } from "lucide-react";
import { AccessForms } from "@/components/access/AccessForms";
import { SavedProfiles } from "@/components/access/SavedProfiles";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useProfilesStore } from "@/store/useProfilesStore";
import { useSessionStore } from "@/store/useSessionStore";
import type { IPTVProfile, NewProfileInput } from "@/types/profile";

export function PlaylistAccessScreen() {
  const profiles = useProfilesStore((state) => state.profiles);
  const isLoading = useProfilesStore((state) => state.isLoading);
  const addProfile = useProfilesStore((state) => state.addProfile);
  const editProfile = useProfilesStore((state) => state.editProfile);
  const removeProfile = useProfilesStore((state) => state.removeProfile);
  const touchProfile = useProfilesStore((state) => state.touchProfile);
  const setActiveProfile = useSessionStore((state) => state.setActiveProfile);
  const [editingProfileId, setEditingProfileId] = useState<string | undefined>(undefined);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const editingProfile = profiles.find((profile) => profile.id === editingProfileId);

  async function handleAccess(input: NewProfileInput, shouldSave: boolean) {
    if (editingProfileId && shouldSave) {
      const updated = await editProfile(editingProfileId, input);
      if (updated) {
        setEditingProfileId(undefined);
        setShowCreateForm(false);
        setActiveProfile(updated);
      }
      return;
    }
    const profile = shouldSave ? await addProfile(input) : createEphemeralProfile(input);
    setEditingProfileId(undefined);
    setShowCreateForm(false);
    setActiveProfile(profile);
  }

  async function handleSelect(id: string) {
    setEditingProfileId(undefined);
    const profile = await touchProfile(id);
    if (profile) {
      setActiveProfile(profile);
    }
  }

  return (
    <main className="tv-shell">
      <header className="tv-header">
        <div className="tv-brand"><Play /> DAVID TV</div>
        <ThemeToggle />
      </header>
      <div className="tv-access">
        <h1>Tu tele,<br />donde quieras.</h1>
        <section className="grid min-w-0 gap-3">
        <motion.div animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 20 }} transition={{ duration: 0.35 }}>
          <SavedProfiles
            isLoading={isLoading}
            onDelete={removeProfile}
            onEdit={(id) => {
              setEditingProfileId(id);
              setShowCreateForm(true);
            }}
            onSelect={handleSelect}
            profiles={profiles}
          />
        </motion.div>

        <motion.div animate={{ opacity: 1, y: 0 }} className="glass-panel rounded-3xl p-3" initial={{ opacity: 0, y: 16 }} transition={{ delay: 0.05, duration: 0.35 }}>
          <button
            className="glass-button-primary inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            onClick={() => {
              if (editingProfileId) {
                setEditingProfileId(undefined);
              }
              setShowCreateForm((value) => !value);
            }}
            type="button"
          >
            <Plus size={16} />
            {showCreateForm || editingProfile ? "Ocultar formulario" : "Añadir nuevo perfil"}
          </button>
        </motion.div>

        {(showCreateForm || Boolean(editingProfile)) ? (
          <motion.div animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 12 }} transition={{ duration: 0.3 }}>
            <AccessForms
              key={editingProfile?.id ?? "new-profile"}
              editingProfile={editingProfile}
              onAccess={handleAccess}
              onCancelEdit={() => {
                setEditingProfileId(undefined);
                setShowCreateForm(false);
              }}
            />
          </motion.div>
        ) : null}
        </section>
      </div>
    </main>
  );
}

function createEphemeralProfile(input: NewProfileInput): IPTVProfile {
  const timestamp = new Date().toISOString();

  return {
    ...input,
    id: crypto.randomUUID(),
    createdAt: timestamp,
    updatedAt: timestamp,
    lastUsedAt: timestamp,
  };
}
