"use client"

import * as React from "react"
import { arrayRemove, arrayUnion, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export const OTHER_MOLD_BRAND = "Diğer"
export const DEFAULT_MOLD_BRANDS = ["ARDA", "AKS"]

const LEGACY_STORAGE_KEY = "mold_brands"
const moldBrandsRef = doc(db, "settings", "mold_brands")

const cleanBrandName = (value: unknown) => typeof value === "string"
  ? value.trim().replace(/\s+/g, " ")
  : ""

const brandKey = (value: string) => cleanBrandName(value).toLocaleLowerCase("tr-TR")

const uniqueBrands = (values: unknown[]) => {
  const seen = new Set<string>()
  const result: string[] = []

  values.forEach((value) => {
    const cleaned = cleanBrandName(value)
    const key = brandKey(cleaned)
    if (!cleaned || !key || key === brandKey(OTHER_MOLD_BRAND) || seen.has(key)) return
    seen.add(key)
    result.push(cleaned)
  })

  return [...result, OTHER_MOLD_BRAND]
}

type UseMoldBrandsOptions = {
  migrateLegacy?: boolean
}

export function useMoldBrands(
  additionalBrands: Array<string | null | undefined> = [],
  options: UseMoldBrandsOptions = {},
) {
  const [configuredBrands, setConfiguredBrands] = React.useState<string[]>([])
  const [legacyBrands, setLegacyBrands] = React.useState<string[]>([])
  const [legacyLoaded, setLegacyLoaded] = React.useState(false)
  const discoveredBrands = uniqueBrands([...legacyBrands, ...additionalBrands])
    .filter(brand => brand !== OTHER_MOLD_BRAND)
  const discoveredBrandsKey = discoveredBrands
    .map(brandKey)
    .sort((left, right) => left.localeCompare(right, "tr-TR"))
    .join("\u0000")

  React.useEffect(() => {
    const unsubscribe = onSnapshot(moldBrandsRef, (snapshot) => {
      const storedBrands = snapshot.exists() && Array.isArray(snapshot.data().brands)
        ? snapshot.data().brands
        : []
      setConfiguredBrands(uniqueBrands(storedBrands).filter(brand => brand !== OTHER_MOLD_BRAND))
    })

    return unsubscribe
  }, [])

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LEGACY_STORAGE_KEY)
      const parsed = saved ? JSON.parse(saved) : []
      setLegacyBrands(Array.isArray(parsed)
        ? uniqueBrands(parsed).filter(brand => brand !== OTHER_MOLD_BRAND)
        : [])
    } catch {
      setLegacyBrands([])
    } finally {
      setLegacyLoaded(true)
    }
  }, [])

  React.useEffect(() => {
    if (!options.migrateLegacy || !legacyLoaded || discoveredBrands.length === 0) return

    void setDoc(moldBrandsRef, {
      brands: arrayUnion(...discoveredBrands),
      updatedAt: serverTimestamp(),
    }, { merge: true })
  }, [discoveredBrandsKey, legacyLoaded, options.migrateLegacy])

  const brands = React.useMemo(
    () => uniqueBrands([...DEFAULT_MOLD_BRANDS, ...configuredBrands, ...legacyBrands, ...additionalBrands]),
    [additionalBrands, configuredBrands, legacyBrands],
  )

  const addBrand = React.useCallback(async (value: string) => {
    const cleaned = cleanBrandName(value)
    if (!cleaned || brandKey(cleaned) === brandKey(OTHER_MOLD_BRAND)) return

    await setDoc(moldBrandsRef, {
      brands: arrayUnion(cleaned),
      updatedAt: serverTimestamp(),
    }, { merge: true })
    setConfiguredBrands(previous => uniqueBrands([...previous, cleaned]).filter(brand => brand !== OTHER_MOLD_BRAND))
  }, [])

  const deleteBrand = React.useCallback(async (value: string) => {
    const key = brandKey(value)
    if (!key || DEFAULT_MOLD_BRANDS.some(brand => brandKey(brand) === key) || key === brandKey(OTHER_MOLD_BRAND)) {
      return false
    }

    const configuredMatches = configuredBrands.filter(brand => brandKey(brand) === key)
    const nextLegacyBrands = legacyBrands.filter(brand => brandKey(brand) !== key)
    window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify([...nextLegacyBrands, OTHER_MOLD_BRAND]))
    setLegacyBrands(nextLegacyBrands)
    setConfiguredBrands(previous => previous.filter(brand => brandKey(brand) !== key))

    if (configuredMatches.length > 0) {
      await setDoc(moldBrandsRef, {
        brands: arrayRemove(...configuredMatches),
        updatedAt: serverTimestamp(),
      }, { merge: true })
    }
    return true
  }, [configuredBrands, legacyBrands])

  return {
    brands,
    addBrand,
    deleteBrand,
    isProtectedBrand: (value: string) => {
      const key = brandKey(value)
      return key === brandKey(OTHER_MOLD_BRAND)
        || DEFAULT_MOLD_BRANDS.some(brand => brandKey(brand) === key)
    },
  }
}
