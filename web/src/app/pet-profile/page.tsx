"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { api, ApiError, assetUrl, type PetInput } from "@/lib/api";
import type { Pet, PetType } from "@/lib/types";

/** Species options mirror the backend enum; the icons follow design slide 31. */
const SPECIES: { key: PetType; label: string; icon: string }[] = [
  { key: "cat", label: "Cat", icon: "🐈" },
  { key: "dog", label: "Dog", icon: "🐕" },
  { key: "rabbit", label: "Rabbit", icon: "🐇" },
  { key: "bird", label: "Bird", icon: "🦜" },
  { key: "fish", label: "Fish", icon: "🐠" },
  { key: "other", label: "Other", icon: "🐾" },
];

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export default function PetProfilePage() {
  const router = useRouter();
  const { user, status, refresh } = useAuth();

  const [pets, setPets] = useState<Pet[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [petType, setPetType] = useState<PetType>("cat");
  const [breed, setBreed] = useState("");
  const [age, setAge] = useState("");

  // A new pet has no id yet, and the photo endpoint needs one — so the file is held
  // here and uploaded immediately after the pet is created.
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [existingPhoto, setExistingPhoto] = useState<string | undefined>();
  const fileInput = useRef<HTMLInputElement>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    api
      .listPets()
      .then(({ pets }) => setPets(pets))
      .catch(() => setPets([]))
      .finally(() => setLoading(false));
  }, [status]);

  // Object URLs hold the file in memory until revoked.
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setPetType("cat");
    setBreed("");
    setAge("");
    setPhotoFile(null);
    setExistingPhoto(undefined);
    setError(null);
  }

  function startEditing(pet: Pet) {
    setEditingId(pet.id);
    setName(pet.name);
    setPetType(pet.petType);
    setBreed(pet.breed ?? "");
    setAge(pet.ageYears != null ? String(pet.ageYears) : "");
    setPhotoFile(null);
    setExistingPhoto(pet.photoUrl);
    setError(null);
  }

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Checked here as well as server-side, so the user finds out before uploading
    // several megabytes.
    if (file.size > MAX_PHOTO_BYTES) {
      setError("That image is larger than 5 MB. Please pick a smaller one.");
      e.target.value = "";
      return;
    }
    setError(null);
    setPhotoFile(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const input: PetInput = {
      name: name.trim(),
      petType,
      breed: breed.trim() || undefined,
      ageYears: age ? Number(age) : undefined,
    };

    try {
      const { pet } = editingId
        ? await api.updatePet(editingId, input)
        : await api.createPet(input);

      if (photoFile) {
        try {
          await api.uploadPetPhoto(pet.id, photoFile);
        } catch (err) {
          // The pet saved; only the photo failed. Say so precisely rather than
          // implying the whole thing was lost.
          setError(
            `${pet.name} was saved, but the photo did not upload: ${
              err instanceof Error ? err.message : "unknown error"
            }`
          );
          setSaving(false);
          await refresh();
          const { pets } = await api.listPets();
          setPets(pets);
          return;
        }
      }

      // /home reads pets from the session, so it has to be re-read.
      await refresh();
      router.replace("/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError("Please check the details — a name and species are required.");
      } else {
        setError(err instanceof Error ? err.message : "Could not save this pet.");
      }
      setSaving(false);
    }
  }

  async function handleDelete(pet: Pet) {
    setError(null);
    try {
      await api.deletePet(pet.id);
      const { pets } = await api.listPets();
      setPets(pets);
      if (editingId === pet.id) resetForm();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove this pet.");
    }
  }

  const previewSrc = photoPreview ?? assetUrl(existingPhoto);
  const speciesIcon = SPECIES.find((s) => s.key === petType)?.icon ?? "🐾";

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <span className="chip">★ Step 2 of 3 · Meet your pet</span>
        <h1 className="mt-4 font-display text-4xl font-extrabold">
          Tell us who they are.
        </h1>
        <p className="mt-2 max-w-xl text-ink-500">
          We&apos;ll tune food, treats, and toys to fit them — not just their species.
          You can add more pets later.
        </p>

        {loading && status === "authenticated" && (
          <div className="mt-8 h-64 animate-pulse rounded-3xl bg-cream" />
        )}

        {!loading && pets.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-bold uppercase tracking-wide text-ink-500">
              Your pets
            </h2>
            <ul className="mt-3 flex flex-wrap gap-3">
              {pets.map((pet) => (
                <li
                  key={pet.id}
                  className={`flex items-center gap-3 rounded-2xl bg-white p-3 pr-4 shadow-card ${
                    editingId === pet.id ? "ring-2 ring-brand" : ""
                  }`}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-soft text-lg">
                    {pet.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={assetUrl(pet.photoUrl)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      SPECIES.find((s) => s.key === pet.petType)?.icon ?? "🐾"
                    )}
                  </span>
                  <span className="text-sm">
                    <strong className="block">{pet.name}</strong>
                    <span className="text-ink-400">
                      {pet.breed || pet.petType}
                      {pet.ageYears ? ` · ${pet.ageYears} yr` : ""}
                    </span>
                  </span>
                  <button
                    onClick={() => startEditing(pet)}
                    className="ml-2 text-sm font-semibold text-brand"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => void handleDelete(pet)}
                    className="text-sm font-semibold text-ink-400 hover:text-accent-coral"
                    aria-label={`Remove ${pet.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {editingId && (
              <button
                onClick={resetForm}
                className="mt-3 text-sm font-semibold text-brand"
              >
                + Add another pet instead
              </button>
            )}
          </section>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-8 rounded-3xl bg-white p-7 shadow-card"
        >
          <h2 className="font-display text-2xl font-extrabold">
            {editingId ? `Edit ${name || "pet"}` : "Add a pet"}
          </h2>

          {/* photo */}
          <div className="mt-6 flex items-center gap-5">
            <span className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-soft text-4xl">
              {previewSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewSrc} alt="" className="h-full w-full object-cover" />
              ) : (
                speciesIcon
              )}
            </span>
            <div>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={pickPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="btn-ghost px-4 py-2 text-sm"
              >
                {previewSrc ? "Change photo" : "Add a photo"}
              </button>
              {photoFile && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    if (fileInput.current) fileInput.current.value = "";
                  }}
                  className="ml-2 text-sm font-semibold text-ink-400"
                >
                  Clear
                </button>
              )}
              <p className="mt-1 text-xs text-ink-400">JPEG, PNG or WebP · up to 5 MB</p>
            </div>
          </div>

          <label className="mt-6 block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
              Name
            </span>
            <input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field mt-1.5"
              placeholder="e.g. Mochi"
            />
          </label>

          <fieldset className="mt-5">
            <legend className="text-xs font-bold uppercase tracking-wide text-ink-500">
              Species
            </legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SPECIES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setPetType(s.key)}
                  aria-pressed={petType === s.key}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 py-3 text-xs font-semibold transition ${
                    petType === s.key
                      ? "border-brand bg-brand-soft text-brand"
                      : "border-transparent bg-cream text-ink-700 hover:bg-cream-200"
                  }`}
                >
                  <span className="text-2xl">{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-400">
              This is what personalises your home page.
            </p>
          </fieldset>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Breed <span className="font-normal text-ink-400">(optional)</span>
              </span>
              <input
                maxLength={60}
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                className="field mt-1.5"
                placeholder="e.g. British Shorthair"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Age in years <span className="font-normal text-ink-400">(optional)</span>
              </span>
              <input
                type="number"
                min={0}
                max={40}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="field mt-1.5"
                placeholder="2"
              />
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-5 rounded-xl bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              {saving ? "Saving…" : editingId ? "Save changes" : "Save & continue →"}
            </button>
            {pets.length > 0 && (
              <button
                type="button"
                onClick={() => router.replace("/home")}
                className="btn-ghost"
              >
                Done
              </button>
            )}
          </div>
          {pets.length === 0 && (
            <button
              type="button"
              onClick={() => router.replace("/home")}
              className="mt-3 w-full text-center text-sm font-semibold text-ink-400"
            >
              I&apos;ll do it later
            </button>
          )}
        </form>

        {user && (
          <p className="mt-6 text-center text-xs text-ink-400">
            Signed in as {user.email}
          </p>
        )}
      </main>
    </div>
  );
}
