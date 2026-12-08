import { fontSizes, fontWeights, fonts, makeStyles, radii, sizes, spacing } from '@/shared/theme';

/** Styles the Bill screen parts share. */
export const useBillStyles = makeStyles((colors) => ({
  sectionTitle: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.sm,
  },
  name: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  meta: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  muted: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.small, paddingVertical: spacing.sm },
  label: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption, marginBottom: 5 },
  input: {
    minHeight: sizes.touchTarget,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    color: colors.ink,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  list: { gap: spacing.sm },
  divider: { height: 1, backgroundColor: colors.borderCard, marginVertical: spacing.sm },
}));
