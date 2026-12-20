import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Turnstile, TURNSTILE_ENABLED } from '@/components/turnstile'
import { AuthLayout } from './AuthLayout'

type Values = {
  organizationName: string
  firstName: string
  lastName: string
  email: string
  password: string
}

export function RegisterPage() {
  const { t } = useTranslation('auth')
  const { register: signUp } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [captcha, setCaptcha] = useState<string | null>(null)
  // Les messages de validation suivent la langue active.
  const schema = useMemo(
    () =>
      z.object({
        organizationName: z.string().trim().min(2, t('register.orgRequired')),
        firstName: z.string().trim().min(1, t('register.firstRequired')),
        lastName: z.string().trim().min(1, t('register.lastRequired')),
        email: z.email(t('register.emailInvalid')),
        password: z.string().min(8, t('register.passwordMin')),
      }),
    [t],
  )
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { organizationName: '', firstName: '', lastName: '', email: '', password: '' },
  })
  const { errors, isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    if (TURNSTILE_ENABLED && !captcha) {
      setError(t('register.captchaRequired'))
      return
    }
    try {
      // PublicOnly ouvre ensuite les paramètres de la nouvelle structure.
      await signUp(values, captcha)
    } catch (e) {
      setError(errorMessage(e))
    }
  })

  const field = (name: keyof Values, label: string, props: React.ComponentProps<'input'> = {}) => (
    <Field data-invalid={!!errors[name]}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input id={name} aria-invalid={!!errors[name]} {...props} {...form.register(name)} />
      <FieldError errors={[errors[name]]} />
    </Field>
  )

  return (
    <AuthLayout
      title={t('register.title')}
      description={t('register.description')}
      footer={
        <>
          {t('register.alreadyMember')}{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t('register.signIn')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          {field('organizationName', t('register.orgName'), { autoFocus: true, autoComplete: 'organization' })}
          <div className="grid grid-cols-2 gap-3">
            {field('firstName', t('register.firstName'), { autoComplete: 'given-name' })}
            {field('lastName', t('register.lastName'), { autoComplete: 'family-name' })}
          </div>
          {field('email', t('register.email'), { type: 'email', autoComplete: 'email' })}
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">{t('register.password')}</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              {...form.register('password')}
            />
            <FieldDescription>{t('register.passwordHint')}</FieldDescription>
            <FieldError errors={[errors.password]} />
          </Field>
          <Turnstile onToken={setCaptcha} className="flex justify-center" />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting || (TURNSTILE_ENABLED && !captcha)}
            className="w-full"
          >
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            {t('register.submit')}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
