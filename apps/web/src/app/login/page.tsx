"use client";

import { useMutation } from "@tanstack/react-query";
import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, type User } from "@/lib/api";
import { navigation } from "@/lib/navigation";

export default function LoginPage() {
  const login = useMutation({
    mutationFn: (form: FormData) =>
      api<User>("/auth/login", {
        method: "POST",
        body: Object.fromEntries(form),
      }),
    onSuccess: (user) =>
      window.location.assign(navigation[user.role][0].href),
  });

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <FlaskConical className="mb-2 size-6 text-primary" aria-hidden />
          <CardTitle>
            <h1>Lab Results Portal</h1>
          </CardTitle>
          <CardDescription>Sign in with your clinic account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              login.mutate(new FormData(event.currentTarget));
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="username">Username</FieldLabel>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              {login.error && <FieldError>{login.error.message}</FieldError>}
              <Button type="submit" disabled={login.isPending}>
                {login.isPending ? "Signing in…" : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
