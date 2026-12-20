import { zodResolver } from '@hookform/resolvers/zod'
import { Role } from '@suivi/shared'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { useApiMutation, useGroups } from '@/lib/queries'
import type { User } from '@/lib/types'
import { DurationSelect } from '@/components/app/duration-select'

const NO_GROUP = 'none'

type T = (key: string, opts?: Record<string, unknown>) => string

const schema = (creating: boolean, t: T) =>
  z
    .object({
      firstName: z.string().trim().min(1, t('form.errFirstName')),
      lastName: z.string().trim().min(1, t('form.errLastName')),
      email: z.email(t('form.errEmail')),
      phone: z.string().trim(),
      role: z.enum([Role.Admin, Role.TeamLead, Role.Agent]),
      groupId: z.string(),
      onProbation: z.boolean(),
      workdayMinutes: z.number().nullable(),
      ledGroupIds: z.array(z.string()),
      password: creating
        ? z.string().min(8, t('form.errPasswordMin'))
        : z.string().refine((v) => v === '' || v.length >= 8, t('form.errPasswordOptional')),
    })
    .refine((v) => v.role === Role.Admin || v.phone.length > 0, {
      path: ['phone'],
      message: t('form.errPhoneRequired'),
    })

type Values = z.infer<ReturnType<typeof schema>>

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  defaultRole = Role.Agent,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: User
  /** Rôle proposé à la création (ex. depuis la page des chefs d'équipe) */
  defaultRole?: Role
}) {
  const { t } = useTranslation('users')
  const { settings } = useMe()
  const groups = useGroups()
  const creating = !user
  const roleLabel: Record<Role, string> = {
    [Role.Admin]: t('common:roles.admin'),
    [Role.TeamLead]: t('common:roles.team_lead'),
    [Role.Agent]: t('common:roles.agent'),
  }
  const resolver = useMemo(() => zodResolver(schema(creating, t)), [creating, t])
  const form = useForm<Values>({ resolver })
  const { errors } = form.formState
  const role = useWatch({ control: form.control, name: 'role' })
  // Agents et chefs d'équipe se connectent à l'app mobile avec leur numéro.
  const phoneRequired = role !== Role.Admin
  // Numéro de connexion figé dès la première connexion de l'agent ou du chef (règle de l'API).
  const phoneLocked = !!user && user.role !== Role.Admin && !!user.lastLoginAt
  const leading = role === Role.TeamLead && settings.useGroups

  useEffect(() => {
    if (open) {
      form.reset({
        firstName: user?.firstName ?? '',
        lastName: user?.lastName ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
        role: user?.role ?? defaultRole,
        groupId: user?.groupId ?? NO_GROUP,
        onProbation: user?.onProbation ?? false,
        workdayMinutes: user?.workdayMinutes ?? null,
        ledGroupIds: user ? (groups.data ?? []).filter((g) => g.leaderId === user.id).map((g) => g.id) : [],
        password: '',
      })
    }
    // Groupes relus à l'ouverture seulement : la saisie en cours n'est pas écrasée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user, defaultRole, form, groups.isSuccess])

  const save = useApiMutation(
    (v: Values) => {
      const body = {
        firstName: v.firstName,
        lastName: v.lastName,
        email: v.email,
        phone: phoneLocked ? undefined : v.phone || null,
        role: v.role,
        groupId: v.role === Role.Agent && settings.useGroups && v.groupId !== NO_GROUP ? v.groupId : null,
        onProbation: v.onProbation,
        workdayMinutes: v.role === Role.Agent ? v.workdayMinutes : null,
        password: v.password || undefined,
        ledGroupIds: v.role === Role.TeamLead && settings.useGroups ? v.ledGroupIds : undefined,
      }
      return creating ? api.post('/users', body) : api.patch(`/users/${user.id}`, body)
    },
    {
      success: creating ? t('form.createdToast') : t('form.updatedToast'),
      invalidate: [['users'], ['groups'], ['team-leads']],
      onSuccess: () => onOpenChange(false),
    },
  )

  const input = (
    name: 'firstName' | 'lastName' | 'email' | 'phone' | 'password',
    label: string,
    props: React.ComponentProps<'input'> = {},
  ) => (
    <Field data-invalid={!!errors[name]}>
      <FieldLabel htmlFor={`user-${name}`}>{label}</FieldLabel>
      <Input id={`user-${name}`} aria-invalid={!!errors[name]} {...props} {...form.register(name)} />
      <FieldError errors={[errors[name]]} />
    </Field>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{creating ? t('form.titleCreate') : t('form.titleEdit')}</DialogTitle>
          <DialogDescription>{creating ? t('form.descCreate') : t('form.descEdit')}</DialogDescription>
        </DialogHeader>
        <form id="user-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              {input('firstName', t('form.firstName'), { autoFocus: true })}
              {input('lastName', t('form.lastName'))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {input('email', t('form.email'), { type: 'email', autoComplete: 'off' })}
              <Field data-invalid={!!errors.phone}>
                <FieldLabel htmlFor="user-phone">{phoneRequired ? t('form.phone') : t('form.phoneOptional')}</FieldLabel>
                <Input
                  id="user-phone"
                  type="tel"
                  autoComplete="off"
                  placeholder={t('form.phonePlaceholder')}
                  aria-invalid={!!errors.phone}
                  readOnly={phoneLocked}
                  aria-readonly={phoneLocked}
                  className={phoneLocked ? 'bg-muted text-muted-foreground' : undefined}
                  {...form.register('phone')}
                />
                {phoneLocked ? (
                  <FieldDescription>{t('form.phoneLocked')}</FieldDescription>
                ) : (
                  phoneRequired && !errors.phone && <FieldDescription>{t('form.phoneHint')}</FieldDescription>
                )}
                <FieldError errors={[errors.phone]} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>{t('form.role')}</FieldLabel>
                    <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                      <SelectTrigger className="w-full" aria-label={t('form.role')}>
                        <SelectValue>{(v: Role) => roleLabel[v]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {[Role.Agent, Role.TeamLead, Role.Admin]
                          .filter((r) => settings.useGroups || r !== Role.TeamLead || user?.role === Role.TeamLead)
                          .map((r) => (
                            <SelectItem key={r} value={r}>
                              {roleLabel[r]}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              {role === Role.Agent && settings.useGroups && (
                <Controller
                  control={form.control}
                  name="groupId"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>{t('form.group')}</FieldLabel>
                      <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                        <SelectTrigger className="w-full" aria-label={t('form.group')}>
                          <SelectValue>
                            {(v: string) => (v === NO_GROUP ? t('form.noGroup') : groups.data?.find((g) => g.id === v)?.name)}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_GROUP}>{t('form.noGroup')}</SelectItem>
                          {groups.data?.map((g) => (
                            <SelectItem key={g.id} value={g.id}>
                              {g.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
              )}
            </div>
            {role === Role.Agent && (
              <Controller
                control={form.control}
                name="onProbation"
                render={({ field }) => (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor="user-probation">{t('form.probation')}</FieldLabel>
                      <FieldDescription>{t('form.probationHint')}</FieldDescription>
                    </FieldContent>
                    <Switch id="user-probation" checked={field.value} onCheckedChange={field.onChange} />
                  </Field>
                )}
              />
            )}
            {role === Role.Agent && (
              <Controller
                control={form.control}
                name="workdayMinutes"
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="user-workday">{t('form.workday')}</FieldLabel>
                    <DurationSelect
                      id="user-workday"
                      value={field.value}
                      onChange={field.onChange}
                      inheritLabel={settings.useGroups ? t('form.workdayInheritGroup') : t('form.workdayInheritOrg')}
                    />
                    <FieldDescription>{t('form.workdayHint')}</FieldDescription>
                  </Field>
                )}
              />
            )}
            {leading && (
              <Controller
                control={form.control}
                name="ledGroupIds"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>{t('form.ledGroups')}</FieldLabel>
                    {groups.data?.length ? (
                      <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-1 sm:grid-cols-2">
                        {groups.data.map((g) => {
                          const checked = field.value.includes(g.id)
                          const otherLeader = g.leaderId && g.leaderId !== user?.id
                          return (
                            <label
                              key={g.id}
                              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm hover:bg-muted"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(on) =>
                                  field.onChange(on ? [...field.value, g.id] : field.value.filter((id) => id !== g.id))
                                }
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{g.name}</span>
                                {otherLeader && (
                                  <span className="block text-xs text-muted-foreground">
                                    {checked ? t('form.ledGroupsRemoved') : t('form.ledGroupsHasLeader')}
                                  </span>
                                )}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">{t('form.noGroups')}</p>
                    )}
                    <FieldDescription>{t('form.ledGroupsHint')}</FieldDescription>
                  </Field>
                )}
              />
            )}
            {input('password', creating ? t('form.passwordInitial') : t('form.passwordNew'), {
              type: 'password',
              autoComplete: 'new-password',
            })}
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" form="user-form" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t('form.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
